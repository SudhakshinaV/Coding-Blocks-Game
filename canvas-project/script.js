const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");

if (!ctx) {
  throw new Error("Could not initialize 2D canvas context.");
}

// Initial draw to verify CSS and JavaScript are connected
ctx.clearRect(0, 0, canvas.width, canvas.height);
ctx.fillStyle = "#e5e7eb";
ctx.font = "20px system-ui, -apple-system, sans-serif";
ctx.textAlign = "center";
ctx.textBaseline = "middle";
ctx.fillText("Canvas Ready", canvas.width / 2, canvas.height / 2);

console.log(`Canvas initialized (${canvas.width}x${canvas.height})`);
