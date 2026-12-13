const os = require('node:os');
const originalUserInfo = os.userInfo;
try {
  originalUserInfo();
} catch {
  os.userInfo = () => ({
    username: process.env.USERNAME || 'user',
    uid: -1,
    gid: -1,
    shell: process.env.COMSPEC || 'cmd.exe',
    homedir: process.env.USERPROFILE || process.cwd()
  });
}
