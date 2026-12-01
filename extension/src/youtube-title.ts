function cleanMetadata(value: string): string {
  return value
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/^\s*(?:\d{1,2}[.)]|\(\d{1,2}\)\.)\s*/, '')
    .trim();
}

function trailingArtist(value: string): string | null {
  const parts = value.split(/\s+(?:-|–|—|\|)\s+/);
  if (parts.length < 2) return null;
  const candidate = cleanMetadata(parts[parts.length - 1]);
  return candidate &&
    !/^(?:official|official audio|official video|lyric video|lyrics video|audio|video|visualizer|sfm|mv|pv)$/i.test(
      candidate,
    )
    ? candidate
    : null;
}

export function getYouTubeVideoTrackMetadata(
  videoTitle: string,
  channelName: string,
): { artist: string; title: string } | null {
  const title = videoTitle.trim();
  const artist = channelName.trim();
  return title && artist ? { artist, title } : null;
}

export function parseYouTubeTitle(value: string): {
  artist: string | null;
  title: string | null;
} {
  const rawTitle = cleanMetadata(value);
  const songCue =
    /\b(?:song|official audio|lyric(?:s)? video|music video)\b/i.test(
      rawTitle,
    );
  if (songCue) {
    const quotedSong = rawTitle.match(/["“]([^"“”]+)["”]/);
    if (quotedSong) {
      return {
        artist: trailingArtist(rawTitle),
        title: cleanMetadata(quotedSong[1]),
      };
    }

    const parenthesizedSong = [...rawTitle.matchAll(/\(([^()]+)\)/g)]
      .map((match) => cleanMetadata(match[1]))
      .find(
        (candidate) =>
          candidate &&
          !/\b(?:ft\.?|feat\.?|featuring|official|audio|lyrics?|video|visualizer|sfm|mv|pv)\b/i.test(
            candidate,
          ),
      );
    if (parenthesizedSong) {
      return { artist: trailingArtist(rawTitle), title: parenthesizedSong };
    }
  }

  const title = rawTitle
    .replace(/^(\[[^\]]+\]|【[^】]+】)\s*-*\s*/, '')
    .replace(/\s+(?:MV|PV)$/i, '')
    .replace(
      /\s*[\[(](?:official|music video|lyrics|audio|visualizer|mv|pv)[^\])]*[\])]/gi,
      '',
    )
    .trim();
  if (!title) return { artist: null, title: null };

  const quoted = title.match(/^(.+?)\s*(?:-|–|—|:)\s*["“](.+?)["”]$/);
  const japanese = title.match(/^(.+?)[『｢「](.+?)[」｣』]$/);
  const byArtist = title.match(/^(.+?)\s+\([^)]*\s+by\s+([^)]+)\)$/i);
  const match = quoted ?? japanese;
  if (match) {
    return { artist: cleanMetadata(match[1]), title: cleanMetadata(match[2]) };
  }
  if (byArtist) {
    return {
      artist: cleanMetadata(byArtist[2]),
      title: cleanMetadata(byArtist[1]),
    };
  }

  const parts = title.split(/\s+(?:-|–|—|·)\s+/, 2);
  return parts.length === 2
    ? { artist: cleanMetadata(parts[0]), title: cleanMetadata(parts[1]) }
    : { artist: null, title };
}

export function hasStrongMusicTitleEvidence(value: string): boolean {
  const hasSpecificSongTitle =
    /["“][^"“”]+["”]/.test(value) ||
    /\(([^()]+)\)/.test(value);
  const hasExplicitMusicVideoCue =
    /\b(?:official audio|lyric(?:s)? video|music video)\b/i.test(value);
  if (
    (!hasExplicitMusicVideoCue &&
      !(/\bsong\b/i.test(value) && hasSpecificSongTitle)) ||
    /\b(?:reaction|review|gameplay|playthrough|explained|analysis|ranking)\b/i.test(
      value,
    )
  ) {
    return false;
  }
  const parsed = parseYouTubeTitle(value);
  return Boolean(parsed.title && parsed.title !== cleanMetadata(value));
}
