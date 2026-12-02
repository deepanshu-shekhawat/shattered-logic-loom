import 'dotenv/config';
export const config = {
  port: Number(process.env.PORT || 4000),
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/shattered_logic_loom',
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-me-dev-secret-change-me',
  clientOrigin: process.env.CLIENT_ORIGIN || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:5173'),
  redisUrl: process.env.REDIS_URL || '',
  isProd: process.env.NODE_ENV === 'production',
  isTest: process.env.NODE_ENV === 'test',
};
