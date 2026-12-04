
import readline from 'node:readline/promises';
import { writeFile } from 'node:fs/promises';

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

try {
  const password = await rl.question('Enter your test-account password: ');

  const response = await fetch('http://localhost:5001/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'annmitra.test2026@example.com',
      password,
    }),
  });

  console.log('Login HTTP status:', response.status);

  if (response.ok) {
    const cookies = response.headers.getSetCookie()
      .map((cookie) => cookie.split(';')[0])
      .join('; ');

    await writeFile('/tmp/annmitra-cookie-header.txt', cookies);
    console.log('Login successful. Session cookie saved locally.');
  } else {
    console.log('Login unsuccessful. Check the server response.');
  }
} catch (error) {
  console.error('Login test failed:', error.message);
} finally {
  rl.close();
}
