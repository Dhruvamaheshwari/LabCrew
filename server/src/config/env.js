import 'dotenv/config';

const clientUrls = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim());
if (process.env.VERCEL_URL) clientUrls.push(`https://${process.env.VERCEL_URL}`);

const required = ['MONGO_URI', 'JWT_SECRET'];
for (const k of required) {
  if (!process.env[k]) {
    console.error(`Missing required environment variable: ${k}`);
    process.exit(1);
  }
}
if (process.env.NODE_ENV === 'production' && process.env.JWT_SECRET.length < 32) {
  console.error('JWT_SECRET must be at least 32 characters in production');
  process.exit(1);
}

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  PORT: Number(process.env.PORT) || 5000,
  MONGO_URI: process.env.MONGO_URI,
  JWT_SECRET: process.env.JWT_SECRET,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '12h',
  CLIENT_URL: [...new Set(clientUrls)],
  COOKIE_SECURE: process.env.COOKIE_SECURE === 'true',
  SUPER_ADMIN: {
    name: process.env.SUPER_ADMIN_NAME || 'System Owner',
    username: (process.env.SUPER_ADMIN_USERNAME || '').toLowerCase(),
    email: (process.env.SUPER_ADMIN_EMAIL || '').toLowerCase(),
    password: process.env.SUPER_ADMIN_PASSWORD || '',
  },
};
