class SDK {
  constructor() {
    this.queue = [];
    this.count = 0;
    this.isProcessing = false;
    this.maxRetries = 3;
  }

  log(data) {
    this.queue.push(data);
  }

  #makeRequest(event) {
    this.count++;
    const currentCount = this.count;

    return new Promise((resolve, reject) => {
      setTimeout(() => {
        if (currentCount % 5 === 0) {
          reject(new Error(`Failed to send ${event}`));
        } else {
          resolve();
        }
      }, 100);
    });
  }

  async send() {
    if (this.isProcessing) return;
    this.isProcessing = true;

    try {
      while (this.queue.length > 0) {
        const event = this.queue.shift();

        for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
          try {
            await this.#makeRequest(event);
            console.log(`Success: ${event}`);
            break;
          } catch (error) {
            if (attempt < this.maxRetries) {
              console.log(`---RETRYING ${attempt + 1}/${this.maxRetries}--- ${event}`);
            }
          }
        }
      }
    } finally {
      this.isProcessing = false;
    }
  }
}

export default SDK;
