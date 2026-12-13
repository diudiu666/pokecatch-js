const fs = require('fs');
const p = 'D:/workspaces/pokecatch/save_sync.py';
let t = fs.readFileSync(p, 'utf8');

if (!t.includes("pong")) {
  const anchor = "    def do_POST(self):\n";
  const guard = "    def do_POST(self):\n" +
    "        if self.path.rstrip('/') not in ('/save', ''):\n" +
    "            self.send_response(200)\n" +
    "            self._cors()\n" +
    "            self.end_headers()\n" +
    "            self.wfile.write(b'pong')\n" +
    "            return\n";
  t = t.replace(anchor, guard);
  fs.writeFileSync(p, t, 'utf8');
  console.log('已加 ping 分支');
} else {
  console.log('已有 ping 分支');
}
