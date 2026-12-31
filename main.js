"use strict";

const { app, BrowserWindow, dialog, ipcMain, shell } = require("electron");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const NodeID3 = require("node-id3");

const AUDIO_EXTENSIONS = new Set([".mp3", ".wav", ".flac", ".ogg", ".m4a"]);

let mainWindow = null;

function getUserDataPaths() {
  const userDataDir = app.getPath("userData");
  const coversDir = path.join(userDataDir, "covers");
  return {
    userDataDir,
    coversDir,
    libraryPath: path.join(userDataDir, "library.json"),
    settingsPath: path.join(userDataDir, "settings.json")
  };
}

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, "utf8");
    return JSON.parse(raw);
  } catch (_) {
    return fallback;
  }
}

function writeJsonSafe(filePath, data) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf8");
}

function hashKey(str) {
  return crypto.createHash("sha1").update(String(str)).digest("hex").slice(0, 16);
}

function parseDataUrl(dataUrl) {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(String(dataUrl || ""));
  if (!match) return null;
  const mime = match[1];
  const ext = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg";
  return {
    mime,
    ext,
    buffer: Buffer.from(match[2], "base64")
  };
}

function saveCoverBuffer(trackKey, buffer, mime) {
  if (!buffer || !buffer.length) return "";
  const { coversDir } = getUserDataPaths();
  ensureDir(coversDir);
  const ext = String(mime || "").toLowerCase().includes("png")
    ? "png"
    : String(mime || "").toLowerCase().includes("webp")
      ? "webp"
      : "jpg";
  const coverPath = path.join(coversDir, `${hashKey(trackKey)}.${ext}`);
  fs.writeFileSync(coverPath, buffer);
  return coverPath;
}

function removeSavedCovers(trackKey) {
  const { coversDir } = getUserDataPaths();
  const base = hashKey(trackKey);
  ["jpg", "png", "webp"].forEach((ext) => {
    const p = path.join(coversDir, `${base}.${ext}`);
    try {
      if (fs.existsSync(p)) fs.unlinkSync(p);
    } catch (_) {
      // ignore
    }
  });
}

function parseFilenameMeta(filePath) {
  const base = path.basename(filePath, path.extname(filePath)).replace(/[_]+/g, " ").trim();
  const sepIdx = base.indexOf(" - ");
  if (sepIdx > 0 && sepIdx < base.length - 3) {
    return {
      artist: base.slice(0, sepIdx).trim(),
      title: base.slice(sepIdx + 3).trim()
    };
  }
  return { artist: "", title: base || path.basename(filePath) };
}

function collectAudioFilesRecursive(dirPath, outList) {
  let entries = [];
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch (_) {
    return;
  }
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      collectAudioFilesRecursive(fullPath, outList);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (AUDIO_EXTENSIONS.has(ext)) {
        outList.push(fullPath);
      }
    }
  }
}

function extractTrackMetadata(filePath) {
  const exists = Boolean(filePath && fs.existsSync(filePath));
  const ext = path.extname(filePath || "").toLowerCase();
  const format = ext ? ext.slice(1).toUpperCase() : "AUDIO";
  const fromName = parseFilenameMeta(filePath || "");

  let fileSize = 0;
  if (exists) {
    try {
      fileSize = fs.statSync(filePath).size;
    } catch (_) {
      fileSize = 0;
    }
  }

  const meta = {
    filePath,
    fileUrl: exists ? pathToFileURL(filePath).href : "",
    exists,
    missing: !exists,
    title: fromName.title,
    artist: fromName.artist,
    album: "",
    year: "",
    genre: "",
    comment: "",
    format,
    fileSize,
    duration: 0,
    sampleRate: 0,
    channels: 0,
    coverPath: "",
    coverUrl: ""
  };

  if (exists && ext === ".mp3") {
    try {
      const tags = NodeID3.read(filePath) || {};
      if (tags.title) meta.title = String(tags.title).trim();
      if (tags.artist) meta.artist = String(tags.artist).trim();
      if (tags.album) meta.album = String(tags.album).trim();
      if (tags.year) meta.year = String(tags.year).trim().slice(0, 10);
      if (tags.genre) meta.genre = String(tags.genre).trim();
      if (tags.comment) {
        meta.comment = typeof tags.comment === "string"
          ? tags.comment.trim()
          : String(tags.comment.text || "").trim();
      }
      if (tags.image && tags.image.imageBuffer && tags.image.imageBuffer.length > 0) {
        const mime = tags.image.mime || "image/jpeg";
        const savedCover = saveCoverBuffer(filePath, tags.image.imageBuffer, mime);
        if (savedCover) {
          meta.coverPath = savedCover;
          meta.coverUrl = pathToFileURL(savedCover).href;
        }
      }
    } catch (_) {
      // ignore malformed ID3 tags cleanly
    }
  }

  return meta;
}

function createWindow() {
  const iconPath = path.join(__dirname, "build", "icon.png");
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 1000,
    minHeight: 680,
    backgroundColor: "#121212",
    autoHideMenuBar: true,
    show: false,
    title: "Kouk1 Audio Player",
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.loadFile(path.join(__dirname, "src", "index.html"));

  mainWindow.once("ready-to-show", () => {
    if (mainWindow) mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: "deny" };
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

/* -----------------------------
   IPC Handlers
----------------------------- */
ipcMain.handle("app:get-info", () => ({
  name: app.getName(),
  version: app.getVersion(),
  platform: process.platform,
  arch: process.arch,
  electron: process.versions.electron,
  userData: app.getPath("userData")
}));

ipcMain.handle("dialog:openAudioFiles", async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Выберите аудиофайлы",
    properties: ["openFile", "multiSelections"],
    filters: [
      { name: "Аудиофайлы", extensions: ["mp3", "wav", "flac", "ogg", "m4a"] }
    ]
  });
  if (result.canceled || !Array.isArray(result.filePaths)) return [];
  return result.filePaths;
});

ipcMain.handle("dialog:openAudioFolder", async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Выберите папку с музыкой",
    properties: ["openDirectory"]
  });
  if (result.canceled || !result.filePaths || result.filePaths.length === 0) return [];
  const found = [];
  collectAudioFilesRecursive(result.filePaths[0], found);
  return found;
});

ipcMain.handle("library:load", () => {
  const { libraryPath } = getUserDataPaths();
  const saved = readJsonSafe(libraryPath, []);
  if (!Array.isArray(saved)) return [];

  return saved.map((item) => {
    const filePath = item.filePath || "";
    const exists = Boolean(filePath && fs.existsSync(filePath));
    let coverUrl = "";
    if (item.coverPath && fs.existsSync(item.coverPath)) {
      coverUrl = pathToFileURL(item.coverPath).href;
    } else if (typeof item.coverData === "string" && item.coverData.startsWith("data:image/")) {
      coverUrl = item.coverData;
    }
    return Object.assign({}, item, {
      exists,
      missing: !exists,
      fileUrl: exists ? pathToFileURL(filePath).href : "",
      coverUrl
    });
  });
});

ipcMain.handle("library:save", (_event, tracks) => {
  const { libraryPath } = getUserDataPaths();
  if (!Array.isArray(tracks)) return { ok: false };

  const clean = tracks.map((t) => ({
    id: t.id,
    signature: t.signature,
    filePath: t.filePath || "",
    title: t.title || "",
    artist: t.artist || "",
    album: t.album || "",
    year: t.year || "",
    genre: t.genre || "",
    comment: t.comment || "",
    format: t.format || "AUDIO",
    fileSize: Number(t.fileSize) || 0,
    duration: Number(t.duration) || 0,
    sampleRate: Number(t.sampleRate) || 0,
    channels: Number(t.channels) || 0,
    gradient: t.gradient || "",
    coverPath: t.coverPath || "",
    original: t.original || null
  }));

  try {
    writeJsonSafe(libraryPath, clean);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : String(err) };
  }
});

ipcMain.handle("track:readMeta", (_event, filePath) => {
  if (!filePath || typeof filePath !== "string") return null;
  return extractTrackMetadata(filePath);
});

ipcMain.handle("track:saveMeta", (_event, payload) => {
  const filePath = payload && payload.filePath ? String(payload.filePath) : "";
  const tags = (payload && payload.tags) || {};
  const coverDataUrl = payload && typeof payload.coverData === "string" ? payload.coverData : "";
  const removeCover = Boolean(payload && payload.removeCover);

  let coverPath = payload && payload.existingCoverPath ? String(payload.existingCoverPath) : "";
  let coverUrl = "";
  let imageForId3 = undefined;

  if (removeCover) {
    removeSavedCovers(filePath || tags.title || "track");
    coverPath = "";
    coverUrl = "";
  } else if (coverDataUrl && coverDataUrl.startsWith("data:image/")) {
    const parsed = parseDataUrl(coverDataUrl);
    if (parsed) {
      try {
        coverPath = saveCoverBuffer(filePath || tags.title || "track", parsed.buffer, parsed.mime);
        coverUrl = pathToFileURL(coverPath).href;
        imageForId3 = {
          mime: parsed.mime,
          type: { id: 3, name: "front cover" },
          description: "Cover",
          imageBuffer: parsed.buffer
        };
      } catch (_) {
        coverUrl = coverDataUrl;
      }
    }
  } else if (coverPath && fs.existsSync(coverPath)) {
    coverUrl = pathToFileURL(coverPath).href;
  }

  let wroteId3 = false;
  let id3Error = "";
  const isMp3 = filePath && path.extname(filePath).toLowerCase() === ".mp3";
  const exists = Boolean(filePath && fs.existsSync(filePath));

  if (isMp3 && exists) {
    try {
      const id3Payload = {
        title: String(tags.title || ""),
        artist: String(tags.artist || ""),
        album: String(tags.album || ""),
        year: String(tags.year || ""),
        genre: String(tags.genre || ""),
        comment: {
          language: "rus",
          text: String(tags.comment || "")
        }
      };
      if (removeCover) {
        id3Payload.image = undefined;
      } else if (imageForId3) {
        id3Payload.image = imageForId3;
      }
      const res = NodeID3.update(id3Payload, filePath);
      if (res === true) {
        wroteId3 = true;
      } else {
        id3Error = res && res.message ? res.message : "Не удалось обновить ID3-теги";
      }
    } catch (err) {
      id3Error = err && err.message ? err.message : String(err);
    }
  }

  return {
    savedToLibrary: true,
    isMp3,
    wroteId3,
    id3Error,
    coverPath,
    coverUrl
  };
});

ipcMain.handle("settings:load", () => {
  const { settingsPath } = getUserDataPaths();
  return readJsonSafe(settingsPath, null);
});

ipcMain.handle("settings:save", (_event, settings) => {
  const { settingsPath } = getUserDataPaths();
  try {
    writeJsonSafe(settingsPath, settings || {});
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : String(err) };
  }
});

app.whenReady().then(() => {
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
