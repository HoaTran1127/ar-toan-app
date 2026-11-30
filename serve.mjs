import { createServer } from "vite";

const port = Number(process.argv[2] || process.env.PORT || 8000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`Invalid port: ${process.argv[2]}`);
  process.exit(1);
}

const server = await createServer({
  server: { host: "127.0.0.1", port, strictPort: true },
});
await server.listen();
server.printUrls();
