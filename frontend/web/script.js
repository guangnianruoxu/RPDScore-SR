// ================= 全局变量 =================
let audio_score = 0;
let tapping_score = 0;
let user_id = null;
let current_status = "waiting";

// ================= 获取疾病等级 =================
function getDisabilityLevel(score) {
    if (score >= 0 && score <= 13) {
        return "Early illness";
    } else if (score >= 14 && score <= 30) {
        return "Moderate illness";
    } else if (score >= 31) {
        return "Severe illness";
    }
    return "";
}

// ================= 总分计算 =================
function calc() {
    let q1 = document.querySelector('input[name="item1"]:checked').value;
    let total = parseInt(q1) + audio_score + tapping_score;

    // 更新总分显示
    document.getElementById("totalScore").innerText = total + " Points";
    // 更新疾病等级
    document.getElementById("disabilityLevel").innerText = getDisabilityLevel(total);
}

// ================= 注册用户 + 生成二维码 =================
async function registerUser() {
    try {
        //const res = await fetch("http://127.0.0.1:9000/api/register_user");
        const res = await fetch("http://172.17.21.12:9000/api/register_user");
        const data = await res.json();
        user_id = data.user_id;

        const mobileUrl = `http://172.17.21.12:8400/tapping.html?user_id=${user_id}`;

        QRCode.toDataURL(mobileUrl, function (err, url) {
            if (err) {
                console.error("QR code error:", err);
                return;
            }
            const img = document.createElement("img");
            img.src = url;
            document.getElementById("qrcode").innerHTML = "";
            document.getElementById("qrcode").appendChild(img);
        });

    } catch (err) {
        console.error("Failed to register user:", err);
        document.getElementById("tappingStatus").innerText = "Error: Failed to register user";
    }
}

// ================= 轮询 tapping 状态 + 分数 =================
async function pollScore() {
    if (!user_id) return;

    try {
        //const statusRes = await fetch(`http://127.0.0.1:9000/api/status/${user_id}`);
        const statusRes = await fetch(`http://172.17.21.12:9000/api/status/${user_id}`);
        const statusData = await statusRes.json();

        const tappingStatusEl = document.getElementById("tappingStatus");

        if (statusData.status !== current_status) {
            current_status = statusData.status;

            if (current_status === "waiting") {
                tappingStatusEl.innerText = "Please scan the QR code to start Tapping Task.";
            } else if (current_status === "testing") {
                tappingStatusEl.innerText = "Testing in progress...";
            } else if (current_status === "completed") {
                tappingStatusEl.innerText = "Task completed!";
            }
        }

        //const scoreRes = await fetch(`http://127.0.0.1:9000/api/score/${user_id}`);
        const scoreRes = await fetch(`http://172.17.21.12:9000/api/score/${user_id}`);
        const data = await scoreRes.json();

        if (data.tapping !== undefined && data.tapping !== null) {
            tapping_score = data.tapping;
            tappingStatusEl.innerText = "Tapping Score: " + tapping_score.toFixed(2);
            calc();
        }

        if (data.audio !== undefined && data.audio !== null) {
            audio_score = data.audio;
            updateAudioStatus("completed", audio_score);
            calc();
        }

    } catch (err) {
        console.error("Polling error:", err);
    }

    setTimeout(pollScore, 2000);
}


// ================= 🎤 音频录音（修复版） =================
const recordBtn = document.getElementById('recordBtn');
const audioHint = document.getElementById('audioHint');
const audioStatus = document.getElementById('audioStatus');

let mediaRecorder;
let audioChunks = [];

recordBtn.onclick = async () => {
    // 调试信息
    console.log("=== Debug Info ===");
    console.log("Location:", window.location.href);
    console.log("Is secure context:", window.isSecureContext);
    console.log("User ID:", user_id);
    console.log("MediaDevices available:", !!navigator.mediaDevices);
    console.log("getUserMedia available:", !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia));

    if (!user_id) {
        audioStatus.textContent = "Error: User not registered";
        audioStatus.className = "error";
        return;
    }

    // 检查浏览器支持
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        audioStatus.textContent = "Error: Browser does not support recording";
        audioStatus.className = "error";
        return;
    }

    try {
        // 尝试获取麦克风权限
        console.log("Requesting microphone access...");
        const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
                echoCancellation: true,
                noiseSuppression: true,
                sampleRate: 44100
            }
        });

        console.log("Microphone access granted!");

        mediaRecorder = new MediaRecorder(stream);
        audioChunks = [];

        mediaRecorder.ondataavailable = e => {
            if (e.data.size > 0) audioChunks.push(e.data);
        };

        mediaRecorder.onstart = () => {
            audioHint.classList.add('hidden');
            audioStatus.textContent = "🔴 Recording...";
            audioStatus.className = "recording";
            recordBtn.disabled = true;
            recordBtn.textContent = "Recording...";
        };

        mediaRecorder.onstop = async () => {
            audioStatus.textContent = "Recording completed, calculating...";
            audioStatus.className = "processing";

            const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
            await uploadAudio(audioBlob);

            stream.getTracks().forEach(track => track.stop());

            recordBtn.disabled = false;
            recordBtn.textContent = "🎤 Start Recording";
        };

        mediaRecorder.start();

        // 5秒后自动停止
        setTimeout(() => {
            if (mediaRecorder && mediaRecorder.state === "recording") {
                mediaRecorder.stop();
            }
        }, 5000);

    } catch (err) {
        console.error("=== Microphone Error ===");
        console.error("Error name:", err.name);
        console.error("Error message:", err.message);
        console.error("Full error:", err);

        // 根据错误类型显示不同提示
        if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
            audioStatus.innerHTML = "Microphone access denied.<br>Please click the 🔒 icon in address bar and allow microphone.";
        } else if (err.name === 'NotFoundError') {
            audioStatus.textContent = "No microphone found.";
        } else if (err.name === 'NotReadableError') {
            audioStatus.textContent = "Microphone is already in use.";
        } else {
            audioStatus.textContent = "Error: " + err.message;
        }
        audioStatus.className = "error";

        recordBtn.disabled = false;
    }
};


// ================= 更新音频状态显示 =================
function updateAudioStatus(status, score = null, message = "") {
    audioStatus.className = status;

    switch(status) {
        case "recording":
            audioStatus.textContent = "🔴 Recording...";
            break;
        case "processing":
            audioStatus.textContent = "Recording completed, calculating...";
            break;
        case "completed":
            if (score !== null) {
                audioStatus.textContent = "Audio Score: " + score.toFixed(2);
            }
            break;
        case "error":
            audioStatus.textContent = message || "Error occurred";
            break;
        default:
            audioStatus.textContent = "";
    }
}

// ================= 上传音频到服务器 =================
async function uploadAudio(audioBlob) {
    const formData = new FormData();
    formData.append("file", audioBlob, "recording.webm");
    formData.append("user_id", user_id);

    try {

        const res = await fetch("http://127.0.0.1:9000/api/audio", {
            method: "POST",
            body: formData
        });

        if (!res.ok) {
            const errorData = await res.json();
            throw new Error(errorData.error || `HTTP ${res.status}`);
        }

        const data = await res.json();

        if (data.score !== undefined) {
            audio_score = data.score;
            updateAudioStatus("completed", audio_score);
            calc();
        } else {
            throw new Error("No score returned");
        }

    } catch (err) {
        console.error("Audio upload failed:", err);
        updateAudioStatus("error", null, "Error: " + err.message);
    }
}

// ================= 切换标签页 =================
function switchTab(tabId) {
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.remove('active');
    });
    document.querySelectorAll('.nav-tab').forEach(tab => {
        tab.classList.remove('active');
    });
    document.getElementById(tabId).classList.add('active');
    event.target.classList.add('active');
}

// ================= Reset 功能 =================
document.getElementById('resetBtn').onclick = async () => {
    audio_score = 0;
    tapping_score = 0;

    document.querySelector('input[name="item1"][value="0"]').checked = true;

    document.getElementById('audioHint').classList.remove('hidden');
    audioStatus.textContent = '';
    audioStatus.className = '';
    recordBtn.disabled = false;
    recordBtn.textContent = '🎤 Start Recording';

    document.getElementById('tappingStatus').innerText = 'Please scan QR code to start tapping task.';
    current_status = "waiting";

    await registerUser();
    calc();

    console.log("Reset completed, new user_id:", user_id);
};

// ================= 初始化 =================
window.onload = async () => {
    await registerUser();
    pollScore();
    calc();
};