function parseArgs(argv) {
  const args = { url: "", mode: "steady" };
  const positional = [];

  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--url") {
      args.url = argv[i + 1];
      i += 1;
    } else if (argv[i].startsWith("--url=")) {
      args.url = argv[i].slice("--url=".length);
    } else if (argv[i] === "--mode") {
      args.mode = argv[i + 1];
      i += 1;
    } else if (argv[i].startsWith("--mode=")) {
      args.mode = argv[i].slice("--mode=".length);
    } else if (!argv[i].startsWith("--")) {
      positional.push(argv[i]);
    }
  }

  // npm on some shells can strip option names and pass only values.
  if (!args.url && positional[0]) {
    args.url = positional[0];
  }
  if (args.mode === "steady" && positional[1]) {
    args.mode = positional[1];
  }

  return args;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomFailurePath() {
  const failures = ["/fail/code-bug", "/fail/dependency", "/fail/saturation"];
  return failures[Math.floor(Math.random() * failures.length)];
}

async function fireRequest(baseUrl, path, body = undefined) {
  const response = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined
  });

  console.log(`${new Date().toISOString()} ${path} -> ${response.status}`);
}

async function runSteady(baseUrl) {
  while (true) {
    const useHealthy = Math.random() < 0.95;
    if (useHealthy) {
      await fireRequest(baseUrl, "/checkout", {
        userId: "steady-user",
        amount: 1499,
        currency: "USD"
      });
    } else {
      await fireRequest(baseUrl, randomFailurePath(), {});
    }
    await sleep(500);
  }
}

async function runBurst(baseUrl, failureType) {
  const targetPath = `/fail/${failureType}`;
  for (let i = 0; i < 20; i += 1) {
    await fireRequest(baseUrl, targetPath, {});
    await sleep(500);
  }
}

async function main() {
  const { url, mode } = parseArgs(process.argv.slice(2));
  if (!url) {
    throw new Error("Usage: node scripts/load-gen.js --url <base-url> --mode <steady|burst-...>");
  }

  if (mode === "steady") {
    await runSteady(url);
    return;
  }

  if (!mode.startsWith("burst-")) {
    throw new Error("Invalid mode. Use steady or burst-code-bug|burst-dependency|burst-saturation");
  }

  const failureType = mode.replace("burst-", "");
  await runBurst(url, failureType);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
