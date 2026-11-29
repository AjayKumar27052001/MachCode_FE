function getPreferredResponse(endpoints) {
  if (!Array.isArray(endpoints) || endpoints.length === 0) {
    return Promise.reject(new Error("No endpoints provided"));
  }

  return new Promise((resolve, reject) => {
    const states = endpoints.map(() => ({ status: "pending" }));
    let settled = false;

    const checkWinner = () => {
      if (settled) return;

      for (let i = 0; i < states.length; i++) {
        if (states[i].status === "pending") {
          return;
        }
        if (states[i].status === "fulfilled") {
          settled = true;
          resolve(states[i].value);
          return;
        }
      }

      settled = true;
      reject(new Error("All endpoints failed"));
    };

    endpoints.forEach((url, index) => {
      fetch(url)
        .then((res) => {
          if (!res.ok) {
            throw new Error(`HTTP error: ${res.status}`);
          }
          return res.json();
        })
        .then((data) => {
          states[index] = { status: "fulfilled", value: data };
          checkWinner();
        })
        .catch(() => {
          states[index] = { status: "rejected" };
          checkWinner();
        });
    });
  });
}

export default getPreferredResponse;
