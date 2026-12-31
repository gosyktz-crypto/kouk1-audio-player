"use strict";

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("kouk1Desktop", {
  platform: process.platform,
  arch: process.arch,
  getAppInfo: () => ipcRenderer.invoke("app:get-info")
});
