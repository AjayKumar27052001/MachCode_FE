function composeAsync(...fns) {
  return async function (...args) {
    if (fns.length === 0) return args[0];

    let result = await fns[fns.length - 1](...args);

    for (let i = fns.length - 2; i >= 0; i--) {
      result = await fns[i](result);
    }

    return result;
  };
}

export default composeAsync;
