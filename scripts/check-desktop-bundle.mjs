#!/usr/bin/env node
/**
 * The packaged application is a deliverable, so the gate builds it and looks
 * inside it (`ADR-0187`).
 *
 * The desktop client is named in the project's own goal, and until now nothing
 * in `pnpm verify` knew it existed: `pnpm build` compiles the shell's source and
 * `pnpm --filter @orgdown/desktop dist` turned it into an application, but that
 * was a step somebody remembered to run. A step that is only remembered is a
 * step that is skipped, and the failure it hides is silent — the window opens,
 * the renderer it serves is **last week's build**, and every probe measures a
 * program nobody would ship.
 *
 * So the gate now packages the application and asks four questions about what is
 * actually in the bundle. Each one is a thing that has gone wrong or would go
 * wrong without being noticed:
 *
 * 1. **It is there, and it is executable** — the platform's own shape
 *    (`OrgDown.app` on macOS, `.exe` on Windows, a binary on Linux).
 * 2. **The renderer inside is the build this run just produced** — every asset
 *    `apps/web/dist/index.html` names (with its content hash) is named by the
 *    packaged `web/index.html` **and** present in the packaged `web/assets/`.
 *    A stale or partial copy fails here, by name.
 * 3. **The shell and the service are where `ADR-0076` says** — `out/main.js` and
 *    `preload.cjs` inside the archive, `service/server.js` **outside** it (a
 *    shipped application runs the service with Electron's own Node, which needs
 *    a real file on disk).
 * 4. **The version the application will report is this workspace's version** —
 *    the plist on macOS, the archive's `package.json` everywhere else. That
 *    number is what a plugin's `engines` is judged against (`ADR-0143`), so a
 *    bundle that disagrees with the workspace judges plugins by a version
 *    nobody wrote.
 * 5. **The face of the application is the product's mark** (`ADR-0242`) — the
 *    images inside the icon the Dock and the Finder read, against the colour
 *    the mark's own SVG states, and the copyright line the About panel shows,
 *    which used to be the product's name written under the product's name.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { icnsImages, pixelIs, pngPixels, shareOf } from './lib/png.mjs';

const repo = join(fileURLToPath(import.meta.url), '..', '..');
const desktop = join(repo, 'apps/desktop');
const distribution = join(desktop, 'dist');
/** The name the packager gives the application (`electron-builder.cjs`). */
const productName = JSON.parse(readFileSync(join(desktop, 'package.json'), 'utf8')).productName;

/** Where this platform's packaged application is, and how to reach inside it. */
const bundleOf = () => {
  if (process.platform === 'darwin') {
    const found = existsSync(distribution)
      ? readdirSync(distribution).find((name) => /^mac/.test(name))
      : undefined;
    const contents =
      found === undefined ? null : join(distribution, found, `${productName}.app`, 'Contents');
    return contents === null
      ? null
      : {
          executable: join(contents, 'MacOS', productName),
          resources: join(contents, 'Resources'),
          plist: join(contents, 'Info.plist'),
        };
  }
  if (process.platform === 'win32') {
    const root = join(distribution, 'win-unpacked');
    return { executable: join(root, 'OrgDown.exe'), resources: join(root, 'resources') };
  }
  const root = join(distribution, 'linux-unpacked');
  return { executable: join(root, 'orgdown'), resources: join(root, 'resources') };
};

/**
 * Fails the check with a sentence somebody can act on.
 * @param message - What is wrong.
 */
const fail = (message) => {
  console.error(`打包版检查失败：${message}`);
  process.exitCode = 1;
};

/**
 * Reads the file list out of an asar archive, and one file's contents.
 *
 * The format is a small header followed by the files: `u32` marker, `u32`
 * header size, `u32` json length, the JSON, then the contents at
 * `8 + headerSize`. Written here rather than added as a dependency — this is the
 * only place in the repository that needs to look inside an archive, and reading
 * it is twenty lines.
 *
 * @param path - The archive.
 * @returns Its header and a reader for its files.
 */
const openAsar = (path) => {
  const archive = readFileSync(path);
  const headerSize = archive.readUInt32LE(4);
  const jsonLength = archive.readUInt32LE(12);
  const header = JSON.parse(archive.subarray(16, 16 + jsonLength).toString('utf8'));
  const content = 8 + headerSize;

  /** One file's bytes, or `null` when the archive does not have it. */
  const bytesOf = (name) => {
    /* Paths in an archive are a tree of `files`, one level per segment. */
    const entry = name
      .split('/')
      .reduce((node, segment) => node?.files?.[segment], { files: header.files });
    if (entry === undefined || typeof entry.offset !== 'string') {
      return null;
    }
    const start = content + Number(entry.offset);
    return archive.subarray(start, start + entry.size);
  };

  return {
    header,
    bytes: bytesOf,
    read: (name) => bytesOf(name)?.toString('utf8') ?? null,
  };
};

/**
 * The asset paths an `index.html` asks for, in the order they appear.
 * @param html - The document.
 * @returns Workspace-root-relative paths, e.g. `/assets/index-abc.js`.
 */
const assetsOf = (html) =>
  [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/gu)].map((match) => match[1]);

const bundle = bundleOf();

if (bundle === null || !existsSync(bundle.executable)) {
  fail(
    `没有找到这个平台的打包产物（${bundle?.executable ?? distribution}）。` +
      '先跑 `pnpm --filter @orgdown/desktop dist`。',
  );
} else {
  const mode = statSync(bundle.executable).mode;
  if ((mode & 0o111) === 0) {
    fail(`${bundle.executable} 不是可执行文件。`);
  }

  /*
   * The renderer: the same asset names, and each of those files really in the
   * bundle. Comparing names is comparing content — Vite puts a hash of the file
   * in its name.
   */
  const built = join(repo, 'apps/web/dist');
  const builtIndex = join(built, 'index.html');
  const packagedIndex = join(bundle.resources, 'web', 'index.html');

  if (!existsSync(builtIndex)) {
    fail('`apps/web/dist/index.html` 不在：这一步之前要先 `pnpm run build`。');
  } else if (!existsSync(packagedIndex)) {
    fail(`打包版里没有渲染层：${packagedIndex}。`);
  } else {
    const wanted = assetsOf(readFileSync(builtIndex, 'utf8'));
    const shipped = new Set(assetsOf(readFileSync(packagedIndex, 'utf8')));
    const missing = wanted.filter((asset) => !shipped.has(asset));
    if (missing.length > 0) {
      fail(
        `打包版里的渲染层不是这一次构建的（缺 ${missing.join('、')}）。` +
          '它会把上一版的界面装进应用里，而且看起来一切正常。',
      );
    }
    const absent = wanted.filter(
      (asset) => !existsSync(join(bundle.resources, 'web', asset.replace(/^\//u, ''))),
    );
    if (absent.length > 0) {
      fail(`打包版里少了这些文件：${absent.join('、')}`);
    }
  }

  /* The shell program, and the service beside it rather than inside it. */
  const asarPath = join(bundle.resources, 'app.asar');
  if (!existsSync(asarPath)) {
    fail(`打包版里没有 ${asarPath}。`);
  } else {
    const asar = openAsar(asarPath);
    for (const name of ['out/main.js', 'preload.cjs']) {
      if (asar.read(name) === null) {
        fail(`打包版里的外壳程序缺少 ${name}。`);
      }
    }
    const service = join(bundle.resources, 'service', 'server.js');
    if (!existsSync(service) || statSync(service).size === 0) {
      fail(
        `${service} 不在（ADR-0076 要求服务在外壳旁边，不在归档里：` +
          '打包后的应用要用 Electron 自己的 Node 跑它）。',
      );
    }
    const version = JSON.parse(readFileSync(join(desktop, 'package.json'), 'utf8')).version;
    const packaged = JSON.parse(asar.read('package.json') ?? '{}');
    if (packaged.version !== version) {
      fail(`打包版里写的版本是 ${packaged.version}，工作区是 ${version}。`);
    }

    /*
     * The tray images **inside the delivered application** (`ADR-0242`): macOS
     * tints a `Template` image itself, so a coloured pixel in one of these is
     * something the menu bar would show and no test would notice — the file is
     * generated, and generation is where the mistake would be made.
     */
    for (const name of ['assets/trayTemplate.png', 'assets/trayTemplate@2x.png']) {
      const bytes = asar.bytes(name);
      const image = bytes === null ? null : pngPixels(bytes);
      if (image === null) {
        fail(`打包版里读不到 ${name}，而托盘要用它。`);
        continue;
      }
      let coloured = 0;
      for (let at = 0; at < image.width * image.height; at += 1) {
        const alpha = image.channels === 4 ? image.pixels[at * image.channels + 3] : 255;
        if (alpha >= 200 && !pixelIs(image, at, [0, 0, 0], 0)) {
          coloured += 1;
        }
      }
      if (coloured > 0) {
        fail(
          `${name} 里有 ${coloured} 个不是黑的像素——macOS 自己给模板图上色，` +
            '带颜色的那一份在菜单栏里会是一块色斑（ADR-0242）。',
        );
      }
    }

    if (bundle.plist !== undefined && existsSync(bundle.plist)) {
      const plist = readFileSync(bundle.plist, 'utf8');
      const declared = /<key>CFBundleShortVersionString<\/key>\s*<string>([^<]+)<\/string>/u.exec(
        plist,
      );
      if (declared !== null && declared[1] !== version) {
        fail(`系统看到的版本是 ${declared[1]}，工作区是 ${version}。`);
      }
      /*
       * The line the About panel and the Finder's Get Info show (`ADR-0242`).
       * It used to be the product's name, which is the one thing a reader of
       * that panel already knows.
       */
      const name = productName;
      const copyright = /<key>NSHumanReadableCopyright<\/key>\s*<string>([^<]*)<\/string>/u.exec(
        plist,
      );
      if (copyright !== null && copyright[1].trim() === name) {
        fail(
          `关于面板的版权行写的就是产品名本身（${copyright[1]}）——` +
            '它会说一遍名字，不说这是什么（ADR-0242）。',
        );
      }
    }

    /*
     * The face of the application (`ADR-0265`): the Dock and the Finder read
     * this file. It is measured against the rounded tile shared by the web
     * favicon and the desktop icon, so the two cannot drift apart. macOS only:
     * the other platforms put the icon in the executable, and that is measured
     * as not observed here.
     */
    if (process.platform === 'darwin') {
      const mark = readFileSync(
        join(repo, 'docs/design/logo/source/masters/mark-rounded.svg'),
        'utf8',
      );
      const fill = /<rect[^>]*fill="#([0-9a-fA-F]{6})"/u.exec(mark);
      const icns = join(bundle.resources, 'icon.icns');
      if (fill === null) {
        fail('`docs/design/logo/source/masters/mark-rounded.svg` 里读不到那个颜色。');
      } else if (!existsSync(icns)) {
        fail(`打包版里没有 ${icns}，而 Info.plist 说图标就是它。`);
      } else {
        const colour = [0, 2, 4].map((at) => Number.parseInt(fill[1].slice(at, at + 2), 16));
        const images = icnsImages(readFileSync(icns));
        const painted = images.map((image) => shareOf(image, colour));
        if (images.length === 0) {
          fail(`${icns} 里没有一张能读的图。`);
        } else if (!painted.every((share) => share > 0.5)) {
          fail(
            `应用图标不是产品的 mark：各档里属于 #${fill[1]} 的像素只占 ` +
              `${painted.map((share) => `${Math.round(share * 100)}%`).join('、')}。`,
          );
        }
      }
    }
  }
}

if (process.exitCode !== 1) {
  const relative = bundle === null ? '' : bundle.executable.replace(`${repo}/`, '');
  console.log(`打包版检查通过：${relative}`);
  console.log(
    '渲染层与这一次构建的资产哈希一致，外壳在归档里、服务在归档旁边，' +
      '版本与工作区相同，图标是产品的 mark。',
  );
}
