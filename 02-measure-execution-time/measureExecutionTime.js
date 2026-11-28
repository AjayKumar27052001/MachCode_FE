async function measureExecutionTime(fn, ...args) {
  const startTimer = performance.now();
  try {
    const result = await fn(...args);
    return result;
  } finally {
    const endTimer = performance.now();
    console.log(`Execution time: ${endTimer - startTimer} milliseconds`);
  }
}

export default measureExecutionTime;
