import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const appTarget = (process.env.VITE_APP_TARGET || 'web').trim().toLowerCase();
const isPureGameTarget = appTarget === 'steam' || appTarget === 'mobile-game';
const isOfflineBundle =
  process.env.VITE_STATIC_MODE === 'true' ||
  appTarget === 'steam' ||
  appTarget === 'mobile-game' ||
  appTarget === 'mobile-study';

function buildPureGameManifestJson(rawJson: string): string {
  const manifest = JSON.parse(rawJson) as Record<string, unknown>;
  manifest.name = '福瑞小镇 · Furry Town';
  manifest.short_name = '福瑞小镇';
  manifest.description =
    '治愈系全景像素小镇漫游、25款自研福瑞像素小游戏、空洞肉鸽地牢与六大规则怪谈推理副本。';
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

function pureGameBrandingHtmlPlugin(): Plugin {
  let rootDir = process.cwd();
  let publicDir = 'public';
  let outDir = 'dist';

  return {
    name: 'pure-game-branding-html',
    configResolved(config) {
      rootDir = config.root;
      publicDir = config.publicDir;
      outDir = config.build.outDir;
    },
    configureServer(server) {
      if (!isPureGameTarget) return;
      server.middlewares.use((req, res, next) => {
        const pathname = (req.url || '').split('?')[0];
        if (!publicDir || !pathname.endsWith('/manifest.webmanifest')) {
          next();
          return;
        }
        const manifestSrc = path.resolve(publicDir, 'manifest.webmanifest');
        if (!existsSync(manifestSrc)) {
          next();
          return;
        }
        try {
          const rewritten = buildPureGameManifestJson(readFileSync(manifestSrc, 'utf8'));
          res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          res.end(rewritten);
        } catch {
          next();
        }
      });
    },
    transformIndexHtml(html) {
      let nextHtml = html;
      if (!isOfflineBundle) {
        nextHtml = nextHtml
          .replace(
            /(<link\b[^>]*\bhref=)(["'])\.\/manifest\.webmanifest\2/i,
            '$1$2/manifest.webmanifest$2'
          )
          .replace(
            /(<link\b[^>]*\bhref=)(["'])\.\/icons\/apple-touch-icon\.png\2/i,
            '$1$2/icons/apple-touch-icon.png$2'
          );
      }
      if (!isPureGameTarget) return nextHtml;
      return nextHtml
        .replace(/<title>[\s\S]*?<\/title>/i, '<title>福瑞小镇 · Furry Town</title>')
        .replace(
          /(<meta\b[^>]*\bname=["']description["'][^>]*\bcontent=)["'][^"']*["']/i,
          '$1"福瑞小镇 · Furry Town — 治愈系全景像素小镇漫游、25款自研福瑞像素小游戏、空洞肉鸽地牢与六大规则怪谈推理副本。"'
        );
    },
    closeBundle() {
      if (!isPureGameTarget) return;
      const manifestOut = path.resolve(rootDir, outDir, 'manifest.webmanifest');
      if (!existsSync(manifestOut)) return;
      const rewritten = buildPureGameManifestJson(readFileSync(manifestOut, 'utf8'));
      writeFileSync(manifestOut, rewritten, 'utf8');
    },
  };
}

const PURE_GAME_STUB_COMPONENTS: Readonly<Record<string, string>> = {
  'components/FurryGaokaoAcademyModal': 'FurryGaokaoAcademyModal',
  'components/FurryLeetCode100Modal': 'FurryLeetCode100Modal',
  'components/FurryDemidovichModal': 'FurryDemidovichModal',
  'components/FurryCSQuizModal': 'FurryCSQuizModal',
  'components/PomodoroStudyModal': 'PomodoroStudyModal',
  'components/AdminDebugModal': 'AdminDebugModal',
  'components/AdminCheatPanel': 'AdminCheatPanel',
  'components/Navbar': 'Navbar',
  'pages/AdminPage': 'AdminPage',
  'pages/HomePage': 'HomePage',
  'pages/NoteDetailPage': 'NoteDetailPage',
  'pages/NoteEditorPage': 'NoteEditorPage',
  'pages/ResourcesPage': 'ResourcesPage',
  'pages/GamesPage': 'GamesPage',
};

const PURE_GAME_STUB_PREFIX = '\0pure-game-stub:';

function pureGameStripStudyAdminPlugin(): Plugin {
  let srcDir = path.resolve(process.cwd(), 'src');

  return {
    name: 'pure-game-strip-study-admin',
    apply: 'build',
    enforce: 'pre',
    configResolved(config) {
      srcDir = path.resolve(config.root, 'src');
    },
    resolveId(source, importer) {
      if (!isPureGameTarget || !importer) return null;
      const cleanSource = source.split('?')[0];
      if (!cleanSource.startsWith('.') && !path.isAbsolute(cleanSource)) {
        return null;
      }
      const cleanImporter = importer.split('?')[0];
      const resolvedPath = cleanSource.startsWith('.')
        ? path.resolve(path.dirname(cleanImporter), cleanSource)
        : path.resolve(cleanSource);
      const rel = path
        .relative(srcDir, resolvedPath)
        .replace(/\\/g, '/')
        .replace(/\.(?:tsx|ts|jsx|js)$/, '');
      if (rel.startsWith('..') || !Object.prototype.hasOwnProperty.call(PURE_GAME_STUB_COMPONENTS, rel)) {
        return null;
      }
      return `${PURE_GAME_STUB_PREFIX}${rel}`;
    },
    load(id) {
      if (!isPureGameTarget || !id.startsWith(PURE_GAME_STUB_PREFIX)) return null;
      const rel = id.slice(PURE_GAME_STUB_PREFIX.length);
      const exportName = PURE_GAME_STUB_COMPONENTS[rel];
      if (!exportName) return null;
      return `export function ${exportName}() { return null; }\nexport default ${exportName};\n`;
    },
    transform(code, id) {
      if (!isPureGameTarget) return null;
      const cleanId = id.split('?')[0].replace(/\\/g, '/');
      if (!cleanId.endsWith('/src/index.css')) return null;
      const stripped = code.replace(/^\s*@plugin\s+["']@tailwindcss\/typography["'];\s*$/gm, '');
      return stripped === code ? null : { code: stripped, map: null };
    },
  };
}

const outDirByTarget: Record<string, string> = {
  web: process.env.VITE_STATIC_MODE === 'true' ? 'dist-static' : 'dist',
  steam: 'dist-steam',
  'mobile-game': 'dist-mobile-game',
  'mobile-study': 'dist-mobile-study',
};

export default defineConfig({
  base: isOfflineBundle ? './' : '/',
  plugins: [
    ...(isPureGameTarget ? [pureGameStripStudyAdminPlugin()] : []),
    react(),
    tailwindcss(),
    pureGameBrandingHtmlPlugin(),
  ],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: outDirByTarget[appTarget] ?? 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const norm = id.replace(/\\/g, '/').split('?')[0];
          if (norm.includes('/node_modules/')) {
            if (norm.includes('/node_modules/three/')) return 'vendor-three';
            if (norm.includes('/node_modules/katex/')) return 'vendor-katex';
            if (
              norm.includes('/node_modules/react-router') ||
              norm.includes('/node_modules/@remix-run/')
            ) {
              return 'vendor-router';
            }
            if (norm.includes('/node_modules/lucide-react/')) return 'vendor-icons';
            if (
              norm.includes('/node_modules/react/') ||
              norm.includes('/node_modules/react-dom/') ||
              norm.includes('/node_modules/scheduler/')
            ) {
              return 'vendor-core';
            }
            return undefined;
          }
          if (norm.endsWith('/src/styles/pixel-ui-themes.css')) {
            return 'pixel-ui-themes';
          }
          if (norm.endsWith('/src/lib/editionConfig.ts')) {
            return 'vendor-core';
          }
          if (
            norm.includes('/src/lib/storyArcs/arc0') ||
            norm.includes('/src/lib/storyArcs/loreCast')
          ) {
            return 'story-arcs-data';
          }
          if (
            norm.endsWith('/src/lib/ghostShipScript.ts') ||
            norm.endsWith('/src/lib/snowstormManorScript.ts') ||
            norm.endsWith('/src/lib/midnightZooScript.ts') ||
            norm.endsWith('/src/lib/lighthouseStoryScript.ts') ||
            norm.endsWith('/src/lib/mapleParadeScript.ts') ||
            norm.endsWith('/src/lib/anomalyTrainData.ts') ||
            norm.endsWith('/src/lib/storyArcs/cutsceneStaging.ts')
          ) {
            return 'story-mystery-scripts';
          }
          if (
            norm.endsWith('/src/lib/hiResCharacterSprites.ts') ||
            norm.endsWith('/src/lib/hiResPetSprites.ts') ||
            norm.endsWith('/src/lib/nb3SpriteEngine.ts') ||
            norm.endsWith('/src/lib/nb3Customization.ts') ||
            norm.endsWith('/src/lib/nb3Actions8fManifest.ts') ||
            norm.endsWith('/src/lib/character.ts') ||
            norm.endsWith('/src/lib/pixelRenderer.ts')
          ) {
            return 'town-sprites';
          }
          if (
            norm.endsWith('/src/lib/lyingFlatBgm.ts') ||
            norm.endsWith('/src/lib/studioAudioPlayer.ts') ||
            norm.endsWith('/src/lib/studioMusicCatalog.ts') ||
            norm.endsWith('/src/lib/sound.ts') ||
            norm.endsWith('/src/lib/pixelfxAudio.ts') ||
            norm.endsWith('/src/lib/earshotAudio.ts') ||
            norm.endsWith('/src/lib/instanceAmbientAudio.ts')
          ) {
            return 'town-audio';
          }
          if (
            norm.endsWith('/src/lib/lyingFlatTypes.ts') ||
            norm.endsWith('/src/lib/townEconomy.ts') ||
            norm.endsWith('/src/lib/storyArcs/sideQuests.ts') ||
            norm.endsWith('/src/lib/storyArcs/worldLoreEggs.ts') ||
            norm.endsWith('/src/lib/friendBonding.ts') ||
            norm.endsWith('/src/lib/petBonding.ts') ||
            norm.endsWith('/src/lib/townTreasureHunt.ts')
          ) {
            return 'town-lore-state';
          }
          if (
            norm.includes('/src/lib/dungeonBgm') ||
            norm.includes('/src/lib/weaponSfx')
          ) {
            return 'dungeon-audio';
          }
          if (
            norm.includes('/src/lib/dungeonBossCatalog24') ||
            norm.includes('/src/lib/dungeonBossEngine')
          ) {
            return 'dungeon-boss';
          }
          if (
            norm.includes('/src/lib/dungeonEnemies')
          ) {
            return 'dungeon-enemies';
          }
          if (
            norm.includes('/src/lib/dungeonWeapons') ||
            norm.includes('/src/lib/dungeonData') ||
            norm.includes('/src/lib/dungeonRelics') ||
            norm.includes('/src/lib/dungeonBindings') ||
            norm.includes('/src/lib/dungeonClearRecords')
          ) {
            return 'dungeon-catalog';
          }
          if (
            norm.includes('/src/lib/dungeonProps') ||
            norm.includes('/src/lib/dungeonRoomLayouts') ||
            norm.includes('/src/lib/dungeonTraps') ||
            norm.includes('/src/lib/dungeonDestructibles') ||
            norm.includes('/src/lib/dungeonSecretWalls') ||
            norm.includes('/src/lib/dungeonVerticalRoutes') ||
            norm.includes('/src/lib/roguelikeDungeon') ||
            norm.includes('/src/lib/dungeonCamera')
          ) {
            return 'dungeon-world';
          }
          if (
            norm.includes('/src/lib/dungeonBiomes') ||
            norm.includes('/src/lib/modularHdSprites') ||
            norm.includes('/src/lib/weaponSignatureVfx') ||
            norm.includes('/src/lib/pixelfxKineticVfx')
          ) {
            return 'dungeon-vfx';
          }
          if (norm.endsWith('/src/data/gaokaoCurriculum.json')) {
            return 'gaokao-curriculum';
          }
          if (norm.includes('/src/lib/gaokao/mathBank')) return 'gaokao-bank-math';
          if (norm.includes('/src/lib/gaokao/physicsBank')) return 'gaokao-bank-physics';
          if (norm.includes('/src/lib/gaokao/chemistryBank')) return 'gaokao-bank-chemistry';
          if (norm.includes('/src/lib/gaokao/biologyBank')) return 'gaokao-bank-biology';
          if (norm.includes('/src/lib/gaokao/englishBank')) return 'gaokao-bank-english';
          if (norm.includes('/src/lib/gaokao/chineseBank')) return 'gaokao-bank-chinese';
          return undefined;
        },
      },
    },
  },
});
