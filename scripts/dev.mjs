import { createServer as createNetServer } from "node:net";
import { createServer } from "vite";

const findFreePort = () => new Promise((resolve, reject) => {
  const probe = createNetServer();
  probe.once("error", reject);
  probe.listen(0, "127.0.0.1", () => {
    const address = probe.address();
    if (!address || typeof address === "string") {
      probe.close();
      reject(new Error("Ein freier Entwicklungsport konnte nicht ermittelt werden."));
      return;
    }
    probe.close(() => resolve(address.port));
  });
});

const appPort = await findFreePort();
const appServer = await createServer({
  configFile: "app/vite.config.ts",
  server: {
    host: "0.0.0.0",
    port: appPort,
  },
});

await appServer.listen();

const appUrl = appServer.resolvedUrls?.local[0];
if (!appUrl) {
  await appServer.close();
  throw new Error("Die lokale App-Adresse konnte nicht ermittelt werden.");
}

const appOrigin = new URL(appUrl).origin;
const landingPort = await findFreePort();
const landingServer = await createServer({
  configFile: "landing/vite.config.ts",
  server: {
    host: "0.0.0.0",
    port: landingPort,
    proxy: {
      "/blutdruck/app": {
        target: appOrigin,
        changeOrigin: true,
      },
    },
  },
});

await landingServer.listen();

const landingUrl = landingServer.resolvedUrls?.local[0];
if (!landingUrl) {
  await landingServer.close();
  await appServer.close();
  throw new Error("Die lokale Landingpage-Adresse konnte nicht ermittelt werden.");
}

console.log(`App:         ${appUrl}`);
console.log(`Landingpage: ${landingUrl}`);

const closeServers = async () => {
  await Promise.all([landingServer.close(), appServer.close()]);
};

process.once("SIGINT", () => void closeServers());
process.once("SIGTERM", () => void closeServers());
