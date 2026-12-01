use std::collections::BTreeMap;

use wasm_bindgen::prelude::*;

const MIN_TRACK_LENGTH_SECONDS: f64 = 30.0;
const MAX_PLAYED_SECONDS: f64 = 240.0;
const MAX_SAMPLE_INTERVAL_MILLISECONDS: f64 = 90_000.0;

#[wasm_bindgen]
pub fn scrobble_threshold_seconds(duration_seconds: f64, threshold_percent: f64) -> f64 {
    if !duration_seconds.is_finite()
        || duration_seconds <= MIN_TRACK_LENGTH_SECONDS
        || !threshold_percent.is_finite()
        || !(10.0..=90.0).contains(&threshold_percent)
    {
        return -1.0;
    }

    (duration_seconds * threshold_percent / 100.0).min(MAX_PLAYED_SECONDS)
}

#[wasm_bindgen]
pub fn should_scrobble(
    duration_seconds: f64,
    played_seconds: f64,
    already_scrobbled: bool,
    threshold_percent: f64,
) -> bool {
    let threshold = scrobble_threshold_seconds(duration_seconds, threshold_percent);
    !already_scrobbled
        && played_seconds.is_finite()
        && played_seconds >= threshold
        && threshold >= 0.0
}

#[wasm_bindgen]
pub fn accumulate_played_seconds(
    total_played_seconds: f64,
    previous_current_time: f64,
    previous_observed_at_ms: f64,
    previous_playing: bool,
    previous_is_ad: bool,
    previous_playback_rate: f64,
    previous_seeking: bool,
    current_time: f64,
    observed_at_ms: f64,
    current_is_ad: bool,
    current_playback_rate: f64,
    current_seeking: bool,
) -> f64 {
    let wall_seconds = (observed_at_ms - previous_observed_at_ms) / 1000.0;
    let media_seconds = current_time - previous_current_time;
    let expected_media_seconds =
        wall_seconds * (previous_playback_rate + current_playback_rate) / 2.0;
    let tolerance = (expected_media_seconds * 0.25).max(2.0);

    if !total_played_seconds.is_finite()
        || total_played_seconds < 0.0
        || !previous_current_time.is_finite()
        || !previous_observed_at_ms.is_finite()
        || !previous_playback_rate.is_finite()
        || previous_playback_rate <= 0.0
        || !current_time.is_finite()
        || !observed_at_ms.is_finite()
        || !current_playback_rate.is_finite()
        || current_playback_rate <= 0.0
        || !previous_playing
        || previous_is_ad
        || previous_seeking
        || current_seeking
        || wall_seconds <= 0.0
        || wall_seconds * 1000.0 > MAX_SAMPLE_INTERVAL_MILLISECONDS
        || media_seconds <= 0.0
        || (media_seconds - expected_media_seconds).abs() > tolerance
        || current_is_ad
    {
        return total_played_seconds.max(0.0);
    }

    total_played_seconds + media_seconds
}

#[wasm_bindgen]
pub fn sign_api_params(params_json: &str, secret: &str) -> Result<String, JsValue> {
    let params: BTreeMap<String, serde_json::Value> = serde_json::from_str(params_json)
        .map_err(|error| JsValue::from_str(&format!("Invalid Last.fm parameters: {error}")))?;
    let mut signature_source = String::new();

    for (key, value) in params {
        if key == "format" || key == "callback" || value.is_null() {
            continue;
        }

        signature_source.push_str(&key);
        match value {
            serde_json::Value::String(value) => signature_source.push_str(&value),
            value => signature_source.push_str(&value.to_string()),
        }
    }

    signature_source.push_str(secret);
    Ok(format!("{:x}", md5::compute(signature_source.as_bytes())))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn follows_last_fm_minimum_track_length_and_threshold() {
        assert_eq!(scrobble_threshold_seconds(30.0, 50.0), -1.0);
        assert_eq!(scrobble_threshold_seconds(180.0, 50.0), 90.0);
        assert_eq!(scrobble_threshold_seconds(180.0, 10.0), 18.0);
        assert_eq!(scrobble_threshold_seconds(900.0, 50.0), 240.0);
        assert_eq!(scrobble_threshold_seconds(180.0, 9.0), -1.0);
        assert_eq!(scrobble_threshold_seconds(f64::NAN, 50.0), -1.0);
    }

    #[test]
    fn refuses_early_duplicate_and_invalid_scrobbles() {
        assert!(!should_scrobble(180.0, 89.0, false, 50.0));
        assert!(should_scrobble(180.0, 90.0, false, 50.0));
        assert!(should_scrobble(180.0, 18.0, false, 10.0));
        assert!(!should_scrobble(180.0, 90.0, true, 50.0));
        assert!(!should_scrobble(30.0, 20.0, false, 50.0));
    }

    #[test]
    fn counts_only_observed_playback_not_pauses_ads_or_seek_jumps() {
        let total = accumulate_played_seconds(
            20.0, 10.0, 1_000.0, true, false, 1.0, false, 14.0, 5_000.0, false, 1.0, false,
        );
        assert_eq!(total, 24.0);
        assert_eq!(
            accumulate_played_seconds(
                20.0, 10.0, 1_000.0, true, false, 2.0, false, 18.0, 5_000.0, false, 2.0, false
            ),
            28.0
        );
        assert_eq!(
            accumulate_played_seconds(
                20.0, 10.0, 1_000.0, false, false, 1.0, false, 14.0, 5_000.0, false, 1.0, false
            ),
            20.0
        );
        assert_eq!(
            accumulate_played_seconds(
                20.0, 10.0, 1_000.0, true, true, 1.0, false, 14.0, 5_000.0, false, 1.0, false
            ),
            20.0
        );
        assert_eq!(
            accumulate_played_seconds(
                20.0, 10.0, 1_000.0, true, false, 1.0, false, 80.0, 5_000.0, false, 1.0, false
            ),
            20.0
        );
        assert_eq!(
            accumulate_played_seconds(
                20.0, 10.0, 1_000.0, true, false, 1.0, true, 14.0, 5_000.0, false, 1.0, false
            ),
            20.0
        );
    }

    #[test]
    fn counts_continuous_playback_across_background_timer_throttling() {
        assert_eq!(
            accumulate_played_seconds(
                20.0, 10.0, 1_000.0, true, false, 1.0, false, 70.0, 61_000.0, false, 1.0, false
            ),
            80.0
        );
        assert_eq!(
            accumulate_played_seconds(
                80.0, 70.0, 61_000.0, true, false, 1.0, false, 160.0, 151_001.0, false, 1.0, false
            ),
            80.0
        );
    }

    #[test]
    fn creates_last_fm_signature_in_sorted_parameter_order() {
        let signature = sign_api_params(
            r#"{"method":"auth.getSession","token":"abc","api_key":"key","format":"json"}"#,
            "secret",
        )
        .unwrap();
        assert_eq!(
            signature,
            format!(
                "{:x}",
                md5::compute("api_keykeymethodauth.getSessiontokenabcsecret")
            )
        );
    }
}
