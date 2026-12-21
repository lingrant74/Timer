const http = require('http');

function listen(app) {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        server,
        url: `http://127.0.0.1:${port}`,
        async close() {
          await new Promise((done) => server.close(done));
        },
      });
    });
  });
}

async function request(base, path, options = {}) {
  const response = await fetch(base + path, options);
  const contentType = response.headers.get('content-type') || '';
  const buffer = Buffer.from(await response.arrayBuffer());
  let body = buffer;
  if (contentType.includes('application/json')) {
    body = buffer.length ? JSON.parse(buffer.toString('utf8')) : null;
  } else if (contentType.startsWith('text/') || contentType.includes('json')) {
    body = buffer.toString('utf8');
  }
  return { status: response.status, headers: response.headers, body, buffer };
}

module.exports = { listen, request, http };
