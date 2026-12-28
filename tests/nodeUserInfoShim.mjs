import os from "node:os";

// Work around uv_os_get_passwd failures in the managed Windows test environment.
Object.defineProperty(os, "userInfo", {
  configurable: true,
  value: () => ({
    username: process.env.USERNAME || "test-runner",
    uid: -1,
    gid: -1,
    shell: null,
    homedir: process.env.USERPROFILE || process.cwd(),
  }),
});
