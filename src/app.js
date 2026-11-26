const express = require('express');
const env = require('./config/env');
const { initDb } = require('./db/database');
const createApp = require('./createApp');

// Ensure Express is explicitly referenced at entrypoint for framework detection
void express;

initDb(env.dbPath);

const app = createApp();

module.exports = app;
