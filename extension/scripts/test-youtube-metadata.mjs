import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const extensionDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);
const { outputFiles } = await build({
  entryPoints: [path.join(extensionDir, 'src', 'youtube-metadata.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
});
const moduleUrl = `data:text/javascript;base64,${Buffer.from(
  outputFiles[0].text,
).toString('base64')}`;
const { getYouTubeMetadata } = await import(moduleUrl);
const titleBundle = await build({
  entryPoints: [path.join(extensionDir, 'src', 'youtube-title.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
});
const titleUrl = `data:text/javascript;base64,${Buffer.from(
  titleBundle.outputFiles[0].text,
).toString('base64')}`;
const { getYouTubeVideoTrackMetadata } = await import(titleUrl);
const sharedBundle = await build({
  entryPoints: [path.join(extensionDir, 'src', 'shared.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
});
const sharedUrl = `data:text/javascript;base64,${Buffer.from(
  sharedBundle.outputFiles[0].text,
).toString('base64')}`;
const {
  hasPlaybackRestarted,
  getErrorMessage,
  isExtensionContextInvalidatedError,
  isMusicSource,
  sendExtensionRuntimeMessage,
} = await import(sharedUrl);
const originalFetch = globalThis.fetch;
const originalWarn = console.warn;

try {
  assert.equal(isMusicSource('title-pattern'), true);
  assert.equal(isMusicSource('not-a-source'), false);
  assert.deepEqual(
    getYouTubeVideoTrackMetadata(
      'FNF Entity Demo Nikusa - Promenade (FC) (4k)',
      'RainyCobra',
    ),
    {
      artist: 'RainyCobra',
      title: 'FNF Entity Demo Nikusa - Promenade (FC) (4k)',
    },
  );
  assert.equal(getYouTubeVideoTrackMetadata('A song title', ''), null);
  assert.equal(
    isExtensionContextInvalidatedError(
      new Error('Extension context invalidated.'),
    ),
    true,
  );
  assert.equal(
    isExtensionContextInvalidatedError({
      message: 'Extension context invalidated.',
    }),
    true,
  );
  assert.equal(
    getErrorMessage({ message: 'Cross-realm failure.' }),
    'Cross-realm failure.',
  );
  assert.equal(
    isExtensionContextInvalidatedError(
      new Error('Could not establish connection. Receiving end does not exist.'),
    ),
    false,
  );
  assert.equal(
    await sendExtensionRuntimeMessage(
      () => ({
        sendMessage: () => {
          throw { message: 'Extension context invalidated.' };
        },
      }),
      {},
    ),
    undefined,
  );
  assert.equal(
    await sendExtensionRuntimeMessage(
      () => ({ sendMessage: async () => 'must not run' }),
      {},
    ),
    undefined,
  );
  assert.equal(
    await sendExtensionRuntimeMessage(
      () => ({
        id: 'trackmark',
        sendMessage: async () => {
          throw { message: 'Extension context invalidated.' };
        },
      }),
      {},
    ),
    undefined,
  );
  await assert.rejects(
    sendExtensionRuntimeMessage(
      () => ({
        id: 'trackmark',
        sendMessage: async () => {
          throw new Error('Unexpected messaging failure.');
        },
      }),
      {},
    ),
    /Unexpected messaging failure/,
  );
  assert.equal(hasPlaybackRestarted(false, 179, 0.5, 180, true), true);
  assert.equal(hasPlaybackRestarted(false, 72, 4, 180, false), true);
  assert.equal(hasPlaybackRestarted(false, 72, 0.5, 180, true), false);
  assert.equal(hasPlaybackRestarted(false, 1.5, 0.5, 180, true), false);
  assert.equal(hasPlaybackRestarted(true, 180, 180, 180, true), true);

  let fetchCount = 0;
  globalThis.fetch = async (input) => {
    fetchCount += 1;
    if (String(input).startsWith('https://www.youtube.com/watch')) {
      return new Response('{"category":"Music"}', { status: 200 });
    }
    return new Response(
      JSON.stringify({
        videoDetails: {
          musicVideoType: 'MUSIC_VIDEO_TYPE_OMV',
          author: 'Track Artist',
          title: 'Track Title',
        },
      }),
      { status: 200 },
    );
  };
  assert.deepEqual(await getYouTubeMetadata('music123456'), {
    category: 'Music',
    isMusic: true,
    musicSource: 'youtube-category',
    artist: 'Track Artist',
    title: 'Track Title',
    album: null,
  });
  assert.equal(fetchCount, 2);

  fetchCount = 0;
  globalThis.fetch = async (input) => {
    fetchCount += 1;
    if (String(input).startsWith('https://www.youtube.com/watch')) {
      return new Response(
        `var ytInitialPlayerResponse = ${JSON.stringify({
          microformat: {
            playerMicroformatRenderer: { category: 'Gaming' },
          },
        })};`,
        { status: 200 },
      );
    }
    return new Response(
      JSON.stringify({
        videoDetails: {
          musicVideoType: 'MUSIC_VIDEO_TYPE_UGC',
          author: 'Creator',
          title: 'Video title',
        },
      }),
      { status: 200 },
    );
  };
  assert.deepEqual(await getYouTubeMetadata('video123456'), {
    category: 'Gaming',
    isMusic: true,
    musicSource: 'youtube-music',
    artist: null,
    title: null,
    album: null,
  });
  assert.equal(fetchCount, 2);

  globalThis.fetch = async (input) => {
    if (String(input).startsWith('https://www.youtube.com/watch')) {
      return new Response(
        `var ytInitialPlayerResponse = ${JSON.stringify({
          microformat: {
            playerMicroformatRenderer: { category: 'Gaming' },
          },
          videoDetails: {
            shortDescription:
              'Provided to YouTube by Example\nBuild Our Machine · DAGames\nBuild Our Machine\nAuto-generated by YouTube.',
          },
        })};`,
        { status: 200 },
      );
    }
    return new Response(JSON.stringify({ videoDetails: {} }), {
      status: 200,
    });
  };
  assert.deepEqual(await getYouTubeMetadata('topic123456'), {
    category: 'Gaming',
    isMusic: true,
    musicSource: 'topic-description',
    artist: 'DAGames',
    title: 'Build Our Machine',
    album: 'Build Our Machine',
  });

  globalThis.fetch = async (input) => {
    if (String(input).startsWith('https://www.youtube.com/watch')) {
      return new Response(
        `var ytInitialPlayerResponse = ${JSON.stringify({
          microformat: {
            playerMicroformatRenderer: { category: 'Gaming' },
          },
          videoDetails: {
            title:
              'BENDY AND THE INK MACHINE SONG (Build Our Machine) LYRIC VIDEO - DAGames',
            author: 'DAGames',
          },
        })};`,
        { status: 200 },
      );
    }
    return new Response(JSON.stringify({ videoDetails: {} }), {
      status: 200,
    });
  };
  assert.deepEqual(await getYouTubeMetadata('bendy123456'), {
    category: 'Gaming',
    isMusic: true,
    musicSource: 'title-pattern',
    artist: 'DAGames',
    title: 'Build Our Machine',
    album: null,
  });

  globalThis.fetch = async (input) => {
    if (String(input).startsWith('https://www.youtube.com/watch')) {
      return new Response(
        `var ytInitialPlayerResponse = ${JSON.stringify({
          microformat: {
            playerMicroformatRenderer: { category: 'Gaming' },
          },
          videoDetails: {
            title:
              'BENDY AND THE INK MACHINE SONG "Spotlight" (ft. CK9C) [SFM] | CG5',
            author: 'CG5',
          },
        })};`,
        { status: 200 },
      );
    }
    return new Response(
      JSON.stringify({
        videoDetails: {
          musicVideoType: 'MUSIC_VIDEO_TYPE_OMV',
          author: 'Cg5',
          title:
            'BENDY AND THE INK MACHINE SONG ▶ "Spotlight" (ft. CK9C) [SFM] | CG5',
        },
      }),
      { status: 200 },
    );
  };
  assert.deepEqual(await getYouTubeMetadata('spotlight12'), {
    category: 'Gaming',
    isMusic: true,
    musicSource: 'youtube-music',
    artist: 'CG5',
    title: 'Spotlight',
    album: null,
  });

  globalThis.fetch = async (input) => {
    if (String(input).startsWith('https://www.youtube.com/watch')) {
      return new Response(
        `var ytInitialPlayerResponse = ${JSON.stringify({
          microformat: {
            playerMicroformatRenderer: { category: 'Gaming' },
          },
          videoDetails: {
            title: 'My reaction to the Bendy song "Build Our Machine"',
            author: 'Video Reactions',
          },
        })};`,
        { status: 200 },
      );
    }
    return new Response(JSON.stringify({ videoDetails: {} }), {
      status: 200,
    });
  };
  assert.deepEqual(await getYouTubeMetadata('reaction123'), {
    category: 'Gaming',
    isMusic: false,
    musicSource: null,
    artist: null,
    title: null,
    album: null,
  });

  globalThis.fetch = async (input) => {
    if (String(input).startsWith('https://www.youtube.com/watch')) {
      return new Response('{"category":"Gaming"}', { status: 200 });
    }
    return new Response(JSON.stringify({ videoDetails: {} }), {
      status: 200,
    });
  };
  assert.deepEqual(await getYouTubeMetadata('gaming12345'), {
    category: 'Gaming',
    isMusic: false,
    musicSource: null,
    artist: null,
    title: null,
    album: null,
  });

  console.warn = () => {};
  globalThis.fetch = async (input) => {
    if (String(input).startsWith('https://www.youtube.com/watch')) {
      return new Response('<html>no category</html>');
    }
    throw new Error('YouTube Music unavailable');
  };
  assert.deepEqual(await getYouTubeMetadata('other123456'), {
    category: null,
    isMusic: null,
    musicSource: null,
    artist: null,
    title: null,
    album: null,
  });

  globalThis.fetch = async (input) =>
    String(input).startsWith('https://www.youtube.com/watch')
      ? new Response('{"category":"Music"}', { status: 200 })
      : new Response(
          JSON.stringify({
            videoDetails: {
              musicVideoType: 'MUSIC_VIDEO_TYPE_OMV',
              author: 'Recovered Artist',
              title: 'Recovered Track',
            },
          }),
          { status: 200 },
        );
  assert.deepEqual(await getYouTubeMetadata('other123456'), {
    category: 'Music',
    isMusic: true,
    musicSource: 'youtube-category',
    artist: 'Recovered Artist',
    title: 'Recovered Track',
    album: null,
  });
} finally {
  globalThis.fetch = originalFetch;
  console.warn = originalWarn;
}

console.log('YouTube metadata tests passed.');
