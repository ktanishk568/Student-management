require('dotenv').config({ quiet: true });

const env = {
  port: Number(process.env.PORT) || 3000,
  jwtSecret: process.env.JWT_SECRET || 'dev_secret_change_in_production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  bcryptSaltRounds: Number(process.env.BCRYPT_SALT_ROUNDS) || 10,
  dbPath: process.env.DB_PATH || (process.env.VERCEL ? '/tmp/students.db' : './data/students.db'),
};

module.exports = env;
