"use strict";

const { contextBridge, ipcRenderer, webUtils } = require("electron");

contextBridge.exposeInMainWorld("kouk1Desktop", {
  isElectron: true,
  platform: process.platform,
  arch: process.arch,
  getAppInfo: () => ipcRenderer.invoke("app:get-info"),
  getPathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file);
    } catch (_) {
      return "";
    }
  },
  openAudioFiles: () => ipcRenderer.invoke("dialog:openAudioFiles"),
  openAudioFolder: () => ipcRenderer.invoke("dialog:openAudioFolder"),
  loadLibrary: () => ipcRenderer.invoke("library:load"),
  saveLibrary: (tracks) => ipcRenderer.invoke("library:save", tracks),
  readTrackMeta: (filePath) => ipcRenderer.invoke("track:readMeta", filePath),
  saveTrackMeta: (payload) => ipcRenderer.invoke("track:saveMeta", payload),
  loadSettings: () => ipcRenderer.invoke("settings:load"),
  saveSettings: (settings) => ipcRenderer.invoke("settings:save", settings)
});
