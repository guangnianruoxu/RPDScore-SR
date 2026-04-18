const urlParams = new URLSearchParams(window.location.search);
const user_id = urlParams.get("user_id");

let tapData = [];
let clickCount = 0;
let timeLeft = 20;

const startBtn = document.getElementById("startBtn");
const timerDiv = document.querySelector(".timer");
const clickCountSpan = document.getElementById("clickCount");
const bottomButtons = document.querySelector(".bottom-buttons");

function getTimeStamp() {
  return performance.now() / 1000;
}

function handleClick(event) {
  if (timeLeft <= 0) return;

  let buttonId = "TappedButtonNone";
  const clickedButton = event.target.closest(".circle-btn");
  if (clickedButton) buttonId = clickedButton.id;

  clickCount++;
  clickCountSpan.textContent = clickCount;

  tapData.push({
    TapTimeStamp: getTimeStamp(),
    TappedButtonId: buttonId,
    TapCoordinate: `{${event.clientX}, ${event.clientY}}`
  });

  if (clickedButton) event.stopPropagation();
}

bottomButtons.querySelectorAll("button").forEach(btn =>
  btn.addEventListener("click", handleClick)
);
document.body.addEventListener("click", handleClick);

startBtn.addEventListener("click", () => {
  event.stopPropagation();

  fetch(`http://172.17.21.12:9000/api/status/${user_id}`, { method: "POST" });

  startBtn.style.display = "none";
  timerDiv.style.display = "block";
  bottomButtons.style.display = "flex";

  setTimeout(endExperiment, 20000);
});

async function endExperiment() {
  timerDiv.innerHTML = "<p>Tapping Task Ended!</p>";
  bottomButtons.style.display = "none";

  await fetch("http://172.17.21.12:9000/api/tapping", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify({ user_id, tapData })
  });
}