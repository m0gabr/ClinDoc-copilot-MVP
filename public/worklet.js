// public/worklet.js

class AudioProcessor extends AudioWorkletProcessor {
    constructor() {
        super();
        this.bufferSize = 4096;
        this.buffer = new Float32Array(this.bufferSize);
        this.bufferIndex = 0;
    }

    process(inputs, outputs, parameters) {
        const input = inputs[0];

        if (input.length > 0) {
            const channelData = input[0];

            for (let i = 0; i < channelData.length; i++) {
                this.buffer[this.bufferIndex++] = channelData[i];

                if (this.bufferIndex >= this.bufferSize) {
                    // Send a full buffer up to the main thread
                    this.port.postMessage(this.buffer);
                    // Reset buffer index
                    this.bufferIndex = 0;
                    this.buffer = new Float32Array(this.bufferSize);
                }
            }
        }

        return true;
    }
}

registerProcessor('audio-processor', AudioProcessor);
