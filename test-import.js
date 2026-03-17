try {
  require('./src/pipeline');
  console.log('OK: All modules imported successfully');
  process.exit(0);
} catch (err) {
  console.error('FAIL:', err.message);
  console.error(err.stack);
  process.exit(1);
}
