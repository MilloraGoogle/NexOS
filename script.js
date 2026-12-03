
let activeWindow = null;
let topWindow = 20;

/* STORAGE */

function readJSON(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback));
  } catch {
    return fallback;
  }
}

let installedApps = readJSON("nexos-installed", []);

function saveInstalled() {
  localStorage.setItem("nexos-installed", JSON.stringify(installedApps));
}

/* DESKTOP ICON POSITIONS */

const iconPositionsKey = "nexos-icon-positions";

function getIconPositions() {
  try {
    return JSON.parse(localStorage.getItem(iconPositionsKey)) || {};
  } catch {
    return {};
  }
}

function saveIconPositions(positions) {
  localStorage.setItem(iconPositionsKey, JSON.stringify(positions));
}

function setupDraggableIcon(icon, id) {
  const positions = getIconPositions();

  if (positions[id]) {
    icon.style.left = positions[id].left + "px";
    icon.style.top = positions[id].top + "px";
  } else {
    const parent = icon.parentElement;
    const allIcons = [...parent.querySelectorAll(".icon")];
    const index = allIcons.indexOf(icon);

    const column = Math.floor(index / 6);
    const row = index % 6;

    icon.style.left = (20 + column * 105) + "px";
    icon.style.top = (20 + row * 100) + "px";
  }

  let dragging = false;
  let moved = false;
  let startX = 0;
  let startY = 0;
  let startLeft = 0;
  let startTop = 0;

  icon.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;

    dragging = true;
    moved = false;

    const rect = icon.getBoundingClientRect();
    const parent = icon.parentElement.getBoundingClientRect();

    startX = event.clientX;
    startY = event.clientY;
    startLeft = rect.left - parent.left;
    startTop = rect.top - parent.top;

    icon.classList.add("dragging");
    icon.setPointerCapture(event.pointerId);
  });

  icon.addEventListener("pointermove", event => {
    if (!dragging) return;

    const dx = event.clientX - startX;
    const dy = event.clientY - startY;

    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      moved = true;
    }

    if (!moved) return;

    const maxLeft = Math.max(
      0,
      icon.parentElement.clientWidth - icon.offsetWidth
    );

    const maxTop = Math.max(
      0,
      icon.parentElement.clientHeight - icon.offsetHeight
    );

    const left = Math.max(0, Math.min(maxLeft, startLeft + dx));
    const top = Math.max(0, Math.min(maxTop, startTop + dy));

    icon.style.left = left + "px";
    icon.style.top = top + "px";
  });

  function stopDragging() {
    if (!dragging) return;

    dragging = false;
    icon.classList.remove("dragging");

    if (moved) {
      const positions = getIconPositions();

      positions[id] = {
        left: parseFloat(icon.style.left) || 0,
        top: parseFloat(icon.style.top) || 0
      };

      saveIconPositions(positions);
    }
  }

  icon.addEventListener("pointerup", stopDragging);

  icon.addEventListener("pointercancel", () => {
    stopDragging();
    moved = false;
  });

  icon.addEventListener("click", event => {
    if (moved) {
      event.stopImmediatePropagation();
      event.preventDefault();
      moved = false;
    }
  }, true);
}

/* STORE APPS */

const storeApps = {
  notes: ["NexNotes", "📝", "Write and save notes.", "Productivity"],
  calculator: ["NexCalc", "🧮", "A working calculator.", "Utilities"],
  calendar: ["NexCalendar", "📅", "Keep track of events.", "Productivity"],
  tasks: ["NexTasks", "✅", "Manage your to-do lists.", "Productivity"],
  paint: ["NexPaint", "🎨", "Draw your own artwork.", "Creativity"],
  snake: ["NexSnake", "🐍", "Play the classic Snake game.", "Entertainment"],
  games: ["NexGames", "🎮", "Your gaming library.", "Entertainment"],
  music: ["NexMusic", "🎵", "Play your own music files.", "Entertainment"],
  clock: ["NexClock", "⏰", "Clock and stopwatch.", "Utilities"]
};

/* NEXLOCK PROFILE */

const PROFILE_KEY = "nexos-lock-profile";
const CREDENTIAL_KEY = "nexos-lock-credential";

let profile = readJSON(PROFILE_KEY, null);
let lockCredential = readJSON(CREDENTIAL_KEY, null);
let isLocked = true;
let setupAvatarData = null;

function saveProfile() {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

function saveCredential() {
  localStorage.setItem(CREDENTIAL_KEY, JSON.stringify(lockCredential));
}

function defaultAvatar() {
  return "data:image/svg+xml," + encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
      <rect width="120" height="120" rx="60" fill="#8064e9"/>
      <text x="60" y="78" text-anchor="middle" font-size="58" fill="white">N</text>
    </svg>
  `);
}

/* HASH CREDENTIAL */

async function hashCredential(value) {
  const data = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", data);

  return Array.from(new Uint8Array(hash))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}

/* LOCK SCREEN */

function updateLockClock() {
  const now = new Date();

  const time = document.getElementById("lockTime");
  const date = document.getElementById("lockDate");
  const taskbarClock = document.getElementById("clock");

  if (time) {
    time.textContent = now.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  if (date) {
    date.textContent = now.toLocaleDateString([], {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric"
    });
  }

  if (taskbarClock) {
    taskbarClock.textContent = now.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit"
    });
  }
}

function refreshLockProfile() {
  if (!profile) return;

  const username = document.getElementById("lockUsername");
  const avatar = document.getElementById("lockAvatar");

  if (username) username.textContent = profile.username;
  if (avatar) avatar.src = profile.avatar || defaultAvatar();
}

function showLockScreen() {
  document.getElementById("lockSetup").classList.add("hidden");
  document.getElementById("nexLock").classList.remove("hidden");

  refreshLockProfile();

  document.getElementById("unlockInput").value = "";
  document.getElementById("unlockStatus").textContent = "";

  isLocked = true;
}

function lockNexOS() {
  if (!profile || !lockCredential) {
    showSetupScreen();
    return;
  }

  document.getElementById("startMenu").classList.add("hidden");
  showLockScreen();
}

function unlockNexOS() {
  isLocked = false;

  document.getElementById("nexLock").classList.add("hidden");
  document.getElementById("lockSetup").classList.add("hidden");
  document.getElementById("unlockInput").value = "";

  activeWindow = null;
}

/* FIRST-TIME SETUP */

function showSetupScreen() {
  document.getElementById("nexLock").classList.add("hidden");
  document.getElementById("lockSetup").classList.remove("hidden");

  document.getElementById("setupStatus").textContent = "";
  document.getElementById("setupAvatarPreview").src = defaultAvatar();

  document.getElementById("setupUsername").value = "";
  document.getElementById("setupCredential").value = "";
  document.getElementById("setupConfirm").value = "";

  setupAvatarData = null;
  updateCredentialPlaceholder();
}

function updateCredentialPlaceholder() {
  const method = document.getElementById("lockMethod").value;
  const input = document.getElementById("setupCredential");
  const confirm = document.getElementById("setupConfirm");

  if (method === "pin") {
    input.placeholder = "Create a 4–8 digit PIN";
    confirm.placeholder = "Confirm your PIN";
    input.maxLength = 8;
    input.inputMode = "numeric";
  } else {
    input.placeholder = "Create a password (8+ characters)";
    confirm.placeholder = "Confirm your password";
    input.maxLength = 128;
    input.inputMode = "text";
  }

  input.value = "";
  confirm.value = "";
}

document.getElementById("lockMethod").onchange =
  updateCredentialPlaceholder;

/* PROFILE PICTURE UPLOAD */

document.getElementById("setupAvatar").onchange = () => {
  const file = document.getElementById("setupAvatar").files[0];
  if (!file) return;

  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    document.getElementById("setupStatus").textContent =
      "Choose a PNG, JPG, or WEBP image.";
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    document.getElementById("setupStatus").textContent =
      "Picture too large. Maximum size is 5 MB.";
    return;
  }

  const reader = new FileReader();

  reader.onload = () => {
    const img = new Image();

    img.onload = () => {
      const canvas = document.createElement("canvas");
      const size = 256;

      canvas.width = size;
      canvas.height = size;

      const ctx = canvas.getContext("2d");

      const scale = Math.max(size / img.width, size / img.height);
      const width = img.width * scale;
      const height = img.height * scale;

      ctx.drawImage(
        img,
        (size - width) / 2,
        (size - height) / 2,
        width,
        height
      );

      setupAvatarData = canvas.toDataURL("image/jpeg", 0.8);

      document.getElementById("setupAvatarPreview").src =
        setupAvatarData;

      document.getElementById("setupStatus").textContent =
        "Profile picture ready! 💜";
    };

    img.onerror = () => {
      document.getElementById("setupStatus").textContent =
        "Could not load that picture.";
    };

    img.src = reader.result;
  };

  reader.readAsDataURL(file);
};

/* CREATE PROFILE AND LOCK */

document.getElementById("createLock").onclick = async () => {
  const username = document.getElementById("setupUsername").value.trim();
  const method = document.getElementById("lockMethod").value;
  const credential = document.getElementById("setupCredential").value;
  const confirm = document.getElementById("setupConfirm").value;
  const status = document.getElementById("setupStatus");

  if (!username) {
    status.textContent = "Please enter a username.";
    return;
  }

  if (method === "pin" && !/^\d{4,8}$/.test(credential)) {
    status.textContent = "Your PIN must contain 4–8 digits.";
    return;
  }

  if (method === "password" && credential.length < 8) {
    status.textContent = "Your password must be at least 8 characters.";
    return;
  }

  if (credential !== confirm) {
    status.textContent = "Your entries do not match.";
    return;
  }

  if (!window.crypto || !crypto.subtle) {
    status.textContent =
      "Secure credential hashing is unavailable in this browser.";
    return;
  }

  const button = document.getElementById("createLock");
  button.disabled = true;
  button.textContent = "Setting up...";

  try {
    const hashed = await hashCredential(credential);

    profile = {
      username,
      avatar: setupAvatarData || defaultAvatar()
    };

    lockCredential = {
      method,
      hash: hashed
    };

    saveProfile();
    saveCredential();

    button.disabled = false;
    button.textContent = "Create NexLock →";

    unlockNexOS();
    refreshLockProfile();
  } catch (error) {
    console.error(error);
    status.textContent = "Could not create NexLock. Please try again.";
    button.disabled = false;
    button.textContent = "Create NexLock →";
  }
};

/* UNLOCK */

document.getElementById("unlockForm").onsubmit = async event => {
  event.preventDefault();

  const input = document.getElementById("unlockInput");
  const status = document.getElementById("unlockStatus");
  const button = document.querySelector("#unlockForm button");

  const value = input.value;

  if (!value) {
    status.textContent = "Enter your PIN or password.";
    return;
  }

  button.disabled = true;
  button.textContent = "Checking...";

  try {
    const hashed = await hashCredential(value);

    if (lockCredential && hashed === lockCredential.hash) {
      unlockNexOS();
    } else {
      status.textContent = "Incorrect PIN or password. Try again.";
      input.value = "";
      input.focus();
    }
  } catch (error) {
    status.textContent = "Could not verify your credential.";
    console.error(error);
  }

  button.disabled = false;
  button.textContent = "Unlock →";
};

/* KEYBOARD SHORTCUTS */

document.addEventListener("keydown", event => {
  if (event.altKey && event.key.toLowerCase() === "t") {
    event.preventDefault();

    if (!isLocked && activeWindow) {
      toggleFullscreen(activeWindow);
    }
  }

  if (event.key === "Escape" && !isLocked && activeWindow) {
    if (activeWindow.classList.contains("fullscreen")) {
      toggleFullscreen(activeWindow);
    }
  }
});

/* WALLPAPER SYSTEM */

const wallpaperKey = "nexos-wallpaper";

function applyWallpaper(image) {
  const desktop = document.getElementById("desktop");
  if (!desktop) return;

  if (image) {
    desktop.style.backgroundImage = `url("${image}")`;
    desktop.style.backgroundSize = "cover";
    desktop.style.backgroundPosition = "center";
    desktop.style.backgroundRepeat = "no-repeat";
    desktop.style.backgroundAttachment = "fixed";
  } else {
    desktop.style.backgroundImage = "";
    desktop.style.backgroundSize = "";
    desktop.style.backgroundPosition = "";
    desktop.style.backgroundRepeat = "";
    desktop.style.backgroundAttachment = "";
  }
}

function loadWallpaper() {
  try {
    const saved = localStorage.getItem(wallpaperKey);
    if (saved) applyWallpaper(saved);
  } catch (error) {
    console.error(error);
  }
}

/* START MENU */

function toggleStart() {
  if (isLocked) return;
  document.getElementById("startMenu").classList.toggle("hidden");
}

/* DESKTOP ICONS */

function renderDesktopApps() {
  document.querySelectorAll("[data-installed-app]").forEach(el => el.remove());

  const icons = document.querySelector(".icons");
  if (!icons) return;

  installedApps.forEach(id => {
    const app = storeApps[id];
    if (!app) return;

    const icon = document.createElement("div");
    icon.className = "icon";
    icon.dataset.installedApp = id;
    icon.innerHTML = `<span>${app[1]}</span><p>${app[0]}</p>`;

    icons.appendChild(icon);

    setupDraggableIcon(icon, id);

    icon.onclick = () => openApp(id);

    icon.addEventListener("contextmenu", event => {
      event.preventDefault();

      if (confirm(`Uninstall ${app[0]}?`)) {
        uninstallApp(id);
      }
    });
  });
}

/* UNINSTALL APPS */

function uninstallApp(id) {
  if (!installedApps.includes(id)) return;

  const app = storeApps[id];
  if (!app) return;

  installedApps = installedApps.filter(appId => appId !== id);
  saveInstalled();

  document.querySelectorAll(".appWindow").forEach(win => {
    if (win.dataset.appId === id) {
      if (win._cleanup) win._cleanup();

      if (activeWindow === win) {
        activeWindow = null;
      }

      win.remove();
    }
  });

  renderDesktopApps();
}

/* NEXSTORE */

function storeHTML() {
  let html = `
    <h2>🛍️ NexStore</h2>
    <p>Discover apps for your NexOS desktop.</p>
  `;

  ["Productivity", "Creativity", "Entertainment", "Utilities"].forEach(category => {
    const apps = Object.entries(storeApps).filter(
      ([id, app]) => app[3] === category
    );

    if (!apps.length) return;

    html += `<h3>${category}</h3>`;

    apps.forEach(([id, app]) => {
      const installed = installedApps.includes(id);

      html += `
        <div class="storeCard">
          <div class="storeIcon">${app[1]}</div>
          <div class="storeInfo">
            <strong>${app[0]}</strong>
            <p>${app[2]}</p>
          </div>
          ${
            installed
              ? `<button data-uninstall="${id}">UNINSTALL</button>`
              : `<button data-get="${id}">GET</button>`
          }
        </div>
      `;
    });
  });

  return html;
}

/* FULLSCREEN */

function toggleFullscreen(win) {
  if (!win || !win.isConnected) return;

  if (win.classList.contains("fullscreen")) {
    win.classList.remove("fullscreen");

    const old = win._oldSize;

    if (old) {
      win.style.left = old.left;
      win.style.top = old.top;
      win.style.width = old.width;
      win.style.height = old.height;
      win.style.transform = old.transform;
    }

    win._oldSize = null;
  } else {
    const rect = win.getBoundingClientRect();

    win._oldSize = {
      left: win.style.left,
      top: win.style.top,
      width: win.style.width,
      height: win.style.height,
      transform: win.style.transform
    };

    win.style.left = rect.left + "px";
    win.style.top = rect.top + "px";
    win.style.width = rect.width + "px";
    win.style.height = rect.height + "px";

    win.classList.add("fullscreen");
  }
}

/* WINDOW DRAGGING AND RESIZING */

function setupWindowControls(win) {
  const bar = win.querySelector(".titleBar");

  win.addEventListener("pointerdown", () => {
    activeWindow = win;
    win.style.zIndex = ++topWindow;
  });

  win.querySelector(".fullscreenBtn").onclick = () => {
    toggleFullscreen(win);
  };

  let dragging = false;
  let offsetX = 0;
  let offsetY = 0;

  bar.addEventListener("pointerdown", event => {
    if (event.target.closest("button")) return;
    if (win.classList.contains("fullscreen")) return;
    if (event.button !== 0) return;

    dragging = true;

    const rect = win.getBoundingClientRect();

    win.style.transform = "none";
    win.style.left = rect.left + "px";
    win.style.top = rect.top + "px";

    offsetX = event.clientX - rect.left;
    offsetY = event.clientY - rect.top;

    bar.setPointerCapture(event.pointerId);
  });

  bar.addEventListener("pointermove", event => {
    if (!dragging) return;

    win.style.left = (event.clientX - offsetX) + "px";
    win.style.top = (event.clientY - offsetY) + "px";
  });

  bar.addEventListener("pointerup", () => dragging = false);
  bar.addEventListener("pointercancel", () => dragging = false);

  win.querySelectorAll(".resizeHandle").forEach(handle => {
    handle.addEventListener("pointerdown", event => {
      if (win.classList.contains("fullscreen")) return;
      if (event.button !== 0) return;

      event.preventDefault();
      event.stopPropagation();

      activeWindow = win;
      win.style.zIndex = ++topWindow;

      const rect = win.getBoundingClientRect();

      const direction = handle.className
        .split(" ")
        .find(name => name.startsWith("resize-"))
        .replace("resize-", "");

      win.style.transform = "none";
      win.style.left = rect.left + "px";
      win.style.top = rect.top + "px";
      win.style.width = rect.width + "px";
      win.style.height = rect.height + "px";

      const startX = event.clientX;
      const startY = event.clientY;
      const startLeft = rect.left;
      const startTop = rect.top;
      const startWidth = rect.width;
      const startHeight = rect.height;

      handle.setPointerCapture(event.pointerId);

      function resize(moveEvent) {
        const dx = moveEvent.clientX - startX;
        const dy = moveEvent.clientY - startY;

        let left = startLeft;
        let top = startTop;
        let width = startWidth;
        let height = startHeight;

        if (direction.includes("e")) width += dx;
        if (direction.includes("s")) height += dy;

        if (direction.includes("w")) {
          width -= dx;
          left += dx;
        }

        if (direction.includes("n")) {
          height -= dy;
          top += dy;
        }

        if (width < 260) {
          if (direction.includes("w")) left -= 260 - width;
          width = 260;
        }

        if (height < 180) {
          if (direction.includes("n")) top -= 180 - height;
          height = 180;
        }

        width = Math.min(width, window.innerWidth - 16);
        height = Math.min(height, window.innerHeight - 64);

        win.style.left = left + "px";
        win.style.top = top + "px";
        win.style.width = width + "px";
        win.style.height = height + "px";
      }

      function stopResize() {
        handle.removeEventListener("pointermove", resize);
        handle.removeEventListener("pointerup", stopResize);
        handle.removeEventListener("pointercancel", stopResize);
      }

      handle.addEventListener("pointermove", resize);
      handle.addEventListener("pointerup", stopResize);
      handle.addEventListener("pointercancel", stopResize);
    });
  });
}

/* OPEN APPS */

function openApp(id) {
  if (isLocked) return;

  const area = document.getElementById("windowArea");

  const builtIn = {
    computer: [
      "🖥️ My Computer",
      "<h2>Welcome to NexOS!</h2><p>Your computer is running perfectly.</p>"
    ],

    files: ["📁 Files", getAppHTML("files")],

    settings: [
      "⚙️ Settings",
      `
        <h2>⚙️ Settings</h2>
        <p>NexOS Version 1.0</p>

        <div class="wallpaperSettings">
          <h3>🖼️ Desktop Wallpaper</h3>
          <p>Customize your desktop background.</p>
          <div id="wallpaperPreview" class="wallpaperPreview"></div>
          <input type="file" id="wallpaperFile" accept="image/png,image/jpeg,image/webp">
          <button id="removeWallpaper">🗑️ Remove Wallpaper</button>
          <p id="wallpaperStatus">Choose an image to change your wallpaper.</p>
        </div>

        <div class="wallpaperSettings">
          <h3>👤 NexLock Profile</h3>
          <p>Username: <strong id="settingsUsername"></strong></p>
          <button id="editLockProfile">Edit Profile Picture / Username</button>
          <hr>
          <h3>🔒 Change PIN / Password</h3>
          <select id="changeLockMethod">
            <option value="pin">PIN</option>
            <option value="password">Password</option>
          </select>
          <input id="oldLockCredential" type="password" placeholder="Current PIN or password">
          <input id="newLockCredential" type="password" placeholder="New PIN or password">
          <input id="confirmLockCredential" type="password" placeholder="Confirm new PIN or password">
          <button id="saveNewCredential">Save New Lock</button>
          <p id="credentialStatus"></p>
        </div>

        <p>Made with 💜</p>
      `
    ]
  };

  if (
    id !== "store" &&
    !builtIn[id] &&
    !installedApps.includes(id)
  ) return;

  let title = "";
  let content = "";

  if (id === "store") {
    title = "🛍️ NexStore";
    content = `<div id="storeContent">${storeHTML()}</div>`;
  } else if (builtIn[id]) {
    title = builtIn[id][0];
    content = builtIn[id][1];
  } else {
    title = storeApps[id][1] + " " + storeApps[id][0];
    content = getAppHTML(id);
  }

  const win = document.createElement("div");

  win.className = "appWindow";
  win.dataset.appId = id;
  win.style.zIndex = ++topWindow;

  win.innerHTML = `
    <div class="titleBar">
      <span>${title}</span>
      <button class="fullscreenBtn" title="Fullscreen (Alt + T)">⛶</button>
      <button class="closeBtn" title="Close">✕</button>
    </div>

    <div class="appContent">${content}</div>

    <div class="resizeHandle resize-n"></div>
    <div class="resizeHandle resize-s"></div>
    <div class="resizeHandle resize-e"></div>
    <div class="resizeHandle resize-w"></div>
    <div class="resizeHandle resize-ne"></div>
    <div class="resizeHandle resize-nw"></div>
    <div class="resizeHandle resize-se"></div>
    <div class="resizeHandle resize-sw"></div>
  `;

  area.appendChild(win);
  activeWindow = win;

  setupWindowControls(win);

  win.querySelector(".closeBtn").onclick = () => {
    if (win._cleanup) win._cleanup();

    if (activeWindow === win) activeWindow = null;

    win.remove();
  };

  if (id === "store") setupStore(win);

  if (storeApps[id] || id === "files") setupApp(id, win);

  if (id === "settings") setupSettings(win);

  document.getElementById("startMenu").classList.add("hidden");
}

/* SETTINGS */

function setupSettings(win) {
  const $ = selector => win.querySelector(selector);

  const preview = $("#wallpaperPreview");
  const fileInput = $("#wallpaperFile");
  const status = $("#wallpaperStatus");

  function updatePreview(image) {
    preview.style.backgroundImage = image
      ? `url("${image}")`
      : "linear-gradient(135deg, #17152f, #493b78, #8064e9)";
  }

  let savedWallpaper = null;

  try {
    savedWallpaper = localStorage.getItem(wallpaperKey);
  } catch {}

  updatePreview(savedWallpaper);

  fileInput.onchange = () => {
    const file = fileInput.files[0];
    if (!file) return;

    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      status.textContent = "Choose PNG, JPG, or WEBP.";
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      status.textContent = "Maximum image size is 10 MB.";
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      const img = new Image();

      img.onload = () => {
        const scale = Math.min(1, 1280 / img.width, 720 / img.height);
        const canvas = document.createElement("canvas");

        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));

        canvas.getContext("2d").drawImage(
          img, 0, 0, canvas.width, canvas.height
        );

        const wallpaper = canvas.toDataURL("image/jpeg", 0.72);

        try {
          localStorage.setItem(wallpaperKey, wallpaper);
          applyWallpaper(wallpaper);
          savedWallpaper = wallpaper;
          updatePreview(wallpaper);
          status.textContent = "Wallpaper saved! 💜";
        } catch {
          status.textContent = "Storage is full. Try a smaller image.";
        }
      };

      img.onerror = () => status.textContent = "Could not load image.";
      img.src = reader.result;
    };

    reader.readAsDataURL(file);
  };

  $("#removeWallpaper").onclick = () => {
    localStorage.removeItem(wallpaperKey);
    applyWallpaper(null);
    updatePreview(null);
    fileInput.value = "";
    status.textContent = "Original wallpaper restored!";
  };

  $("#settingsUsername").textContent = profile.username;

  $("#editLockProfile").onclick = () => {
    const newName = prompt("Enter your new username:", profile.username);
    if (newName === null) return;

    const trimmed = newName.trim();

    if (!trimmed || trimmed.length > 24) {
      alert("Username must be 1–24 characters.");
      return;
    }

    profile.username = trimmed;
    saveProfile();
    refreshLockProfile();
    $("#settingsUsername").textContent = trimmed;
  };

  $("#changeLockMethod").value = lockCredential.method;

  $("#saveNewCredential").onclick = async () => {
    const oldValue = $("#oldLockCredential").value;
    const newValue = $("#newLockCredential").value;
    const confirmValue = $("#confirmLockCredential").value;
    const method = $("#changeLockMethod").value;
    const message = $("#credentialStatus");

    if (await hashCredential(oldValue) !== lockCredential.hash) {
      message.textContent = "Your current PIN or password is incorrect.";
      return;
    }

    if (method === "pin" && !/^\d{4,8}$/.test(newValue)) {
      message.textContent = "PIN must contain 4–8 digits.";
      return;
    }

    if (method === "password" && newValue.length < 8) {
      message.textContent = "Password must be at least 8 characters.";
      return;
    }

    if (newValue !== confirmValue) {
      message.textContent = "The new entries do not match.";
      return;
    }

    lockCredential = {
      method,
      hash: await hashCredential(newValue)
    };

    saveCredential();

    $("#oldLockCredential").value = "";
    $("#newLockCredential").value = "";
    $("#confirmLockCredential").value = "";

    message.textContent = "Your NexLock credential was updated! 🔒";
  };
}

/* STORE BUTTONS */

function setupStore(win) {
  const content = win.querySelector("#storeContent");

  content.querySelectorAll("[data-get]").forEach(button => {
    button.onclick = () => {
      const id = button.dataset.get;

      if (!installedApps.includes(id)) {
        installedApps.push(id);
        saveInstalled();
        renderDesktopApps();
      }

      content.innerHTML = storeHTML();
      setupStore(win);
    };
  });

  content.querySelectorAll("[data-uninstall]").forEach(button => {
    button.onclick = () => {
      const id = button.dataset.uninstall;
      const app = storeApps[id];

      if (confirm(`Uninstall ${app[0]}?`)) {
        uninstallApp(id);

        if (win.isConnected) {
          content.innerHTML = storeHTML();
          setupStore(win);
        }
      }
    };
  });
}

/* APP CONTENT */

function getAppHTML(id) {
  const pages = {
    notes: `
      <h2>My Notes 📝</h2>
      <textarea id="notesText" placeholder="Write something..."></textarea>
      <button id="saveNotes">💾 Save</button>
      <p id="notesStatus"></p>
    `,

    calculator: `
      <h2>🧮 NexCalc</h2>
      <input id="calcDisplay" value="0" readonly>
      <div class="calcGrid">
        ${["7","8","9","÷","4","5","6","×","1","2","3","−","0",".","C","+","="].map(v =>
          `<button class="calcButton" data-key="${v}">${v}</button>`
        ).join("")}
      </div>
    `,

    calendar: `
      <h2>📅 My Calendar</h2>
      <input type="date" id="eventDate">
      <input id="eventName" placeholder="Event name">
      <button id="addEvent">Add event</button>
      <div id="eventList"></div>
    `,

    tasks: `
      <h2>✅ My Tasks</h2>
      <input id="taskInput" placeholder="Enter a task">
      <button id="addTask">Add</button>
      <div id="taskList"></div>
    `,

    paint: `
      <h2>🎨 NexPaint</h2>
      <label>Brush color <input type="color" id="brushColor" value="#8064e9"></label>
      <label>Brush size <input type="range" id="brushSize" min="1" max="30" value="5"></label>
      <button id="clearPaint">Clear</button>
      <button id="savePaint">Save PNG</button>
      <canvas id="paintCanvas" width="500" height="300"></canvas>
    `,

    snake: `
      <h2>🐍 NexSnake</h2>
      <p>Use arrow keys to move.</p>
      <canvas id="snakeCanvas" width="300" height="300"></canvas>
      <p id="snakeScore">Score: 0</p>
      <button id="startSnake">Start / Restart</button>
    `,

    games: `
      <div class="nexGames">
        <h2>🎮 NexGames</h2>
        <p>Welcome to your NexOS gaming hub!</p>

        <div class="gameCard">
          <div class="gameEmoji">🐍</div>
          <h3>NexSnake</h3>
          <p>The classic Snake arcade game.</p>
          <span class="gameAvailable">● AVAILABLE</span>
          <br><br>
          <button id="playNexSnake">▶ PLAY</button>
        </div>

        <p class="gamesComingSoon">More games coming soon!</p>
      </div>
    `,

    music: `
      <h2>🎵 NexMusic</h2>
      <input type="file" id="musicFile" accept="audio/*">
      <audio id="audioPlayer" controls></audio>
      <p>Choose an audio file from your device.</p>
    `,

    clock: `
      <h2>⏰ NexClock</h2>
      <h1 id="bigClock"></h1>
      <p id="bigDate"></p>
      <h3 id="stopwatch">00:00.0</h3>
      <button id="startWatch">Start / Pause</button>
      <button id="resetWatch">Reset</button>
    `,

    files: `
      <h2>📁 Files</h2>
      <input type="file" id="filePicker" multiple>
      <div id="fileList">Choose files to see them here.</div>
    `
  };

  return pages[id] || "<p>App not found.</p>";
}

/* APP FUNCTIONALITY */

function setupApp(id, win) {
  const $ = selector => win.querySelector(selector);

  /* NEXGAMES */

  if (id === "games") {
    $("#playNexSnake").onclick = () => {
      if (!installedApps.includes("snake")) {
        installedApps.push("snake");
        saveInstalled();
        renderDesktopApps();
      }

      openApp("snake");
    };
  }

  /* NOTES */

  if (id === "notes") {
    $("#notesText").value = localStorage.getItem("nexos-notes") || "";

    $("#saveNotes").onclick = () => {
      localStorage.setItem("nexos-notes", $("#notesText").value);
      $("#notesStatus").textContent = "Saved! 💜";
    };
  }

  /* CALCULATOR */

  if (id === "calculator") {
    let first = null;
    let operator = null;
    let fresh = true;

    const display = $("#calcDisplay");

    win.querySelectorAll("[data-key]").forEach(button => {
      button.onclick = () => {
        const k = button.dataset.key;

        if (k === "C") {
          display.value = "0";
          first = null;
          operator = null;
          fresh = true;
        } else if ("0123456789.".includes(k) && k.length === 1) {
          if (fresh) {
            display.value = k === "." ? "0." : k;
            fresh = false;
          } else if (k !== "." || !display.value.includes(".")) {
            display.value += k;
          }
        } else if (["+", "−", "×", "÷"].includes(k)) {
          first = Number(display.value);
          operator = k;
          fresh = true;
        } else if (k === "=" && operator) {
          const b = Number(display.value);
          let result = first;

          if (operator === "+") result += b;
          if (operator === "−") result -= b;
          if (operator === "×") result *= b;
          if (operator === "÷") result = b === 0 ? "Error" : result / b;

          display.value = String(result);
          first = null;
          operator = null;
          fresh = true;
        }
      };
    });
  }

  /* TASKS */

  if (id === "tasks") {
    let tasks = readJSON("nexos-tasks", []);

    function draw() {
      $("#taskList").innerHTML = "";

      tasks.forEach((task, i) => {
        const row = document.createElement("p");
        const check = document.createElement("input");

        check.type = "checkbox";
        check.checked = task.done;

        check.onchange = () => {
          tasks[i].done = check.checked;
          save();
        };

        const label = document.createElement("span");
        label.textContent = " " + task.text;

        if (task.done) label.style.textDecoration = "line-through";

        const del = document.createElement("button");
        del.textContent = "✕";
        del.onclick = () => {
          tasks.splice(i, 1);
          save();
        };

        row.append(check, label, del);
        $("#taskList").appendChild(row);
      });
    }

    function save() {
      localStorage.setItem("nexos-tasks", JSON.stringify(tasks));
      draw();
    }

    $("#addTask").onclick = () => {
      const text = $("#taskInput").value.trim();
      if (!text) return;

      tasks.push({ text, done: false });
      $("#taskInput").value = "";
      save();
    };

    draw();
  }

  /* CALENDAR */

  if (id === "calendar") {
    let events = readJSON("nexos-events", []);

    function draw() {
      $("#eventList").innerHTML = "";

      events.forEach((event, i) => {
        const row = document.createElement("p");
        row.textContent = `${event.date} — ${event.name} `;

        const del = document.createElement("button");
        del.textContent = "✕";
        del.onclick = () => {
          events.splice(i, 1);
          save();
        };

        row.appendChild(del);
        $("#eventList").appendChild(row);
      });
    }

    function save() {
      localStorage.setItem("nexos-events", JSON.stringify(events));
      draw();
    }

    $("#addEvent").onclick = () => {
      const date = $("#eventDate").value;
      const name = $("#eventName").value.trim();

      if (!date || !name) return;

      events.push({ date, name });
      $("#eventName").value = "";
      save();
    };

    draw();
  }

  /* PAINT */

  if (id === "paint") {
    const canvas = $("#paintCanvas");
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    let drawing = false;

    canvas.onpointerdown = event => {
      drawing = true;
      canvas.setPointerCapture(event.pointerId);

      const rect = canvas.getBoundingClientRect();

      ctx.beginPath();
      ctx.moveTo(
        (event.clientX - rect.left) * canvas.width / rect.width,
        (event.clientY - rect.top) * canvas.height / rect.height
      );
    };

    canvas.onpointermove = event => {
      if (!drawing) return;

      const rect = canvas.getBoundingClientRect();

      ctx.lineWidth = $("#brushSize").value;
      ctx.lineCap = "round";
      ctx.strokeStyle = $("#brushColor").value;

      ctx.lineTo(
        (event.clientX - rect.left) * canvas.width / rect.width,
        (event.clientY - rect.top) * canvas.height / rect.height
      );

      ctx.stroke();
    };

    canvas.onpointerup = () => drawing = false;
    canvas.onpointercancel = () => drawing = false;

    $("#clearPaint").onclick = () => {
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    };

    $("#savePaint").onclick = () => {
      const a = document.createElement("a");
      a.download = "nexpaint.png";
      a.href = canvas.toDataURL("image/png");
      a.click();
    };
  }

  /* MUSIC */

  if (id === "music") {
    let currentURL = null;

    $("#musicFile").onchange = () => {
      const file = $("#musicFile").files[0];
      if (!file) return;

      if (currentURL) URL.revokeObjectURL(currentURL);

      currentURL = URL.createObjectURL(file);
      $("#audioPlayer").src = currentURL;
    };

    win._cleanup = () => {
      if (currentURL) URL.revokeObjectURL(currentURL);
    };
  }

  /* CLOCK */

  if (id === "clock") {
    let elapsed = 0;
    let running = false;

    function update() {
      const now = new Date();

      $("#bigClock").textContent = now.toLocaleTimeString();
      $("#bigDate").textContent = now.toDateString();

      $("#stopwatch").textContent =
        `${String(Math.floor(elapsed / 600)).padStart(2, "0")}:` +
        `${String(Math.floor(elapsed / 10) % 60).padStart(2, "0")}.` +
        `${elapsed % 10}`;
    }

    const interval = setInterval(() => {
      if (running) elapsed++;
      update();
    }, 100);

    $("#startWatch").onclick = () => running = !running;

    $("#resetWatch").onclick = () => {
      elapsed = 0;
      running = false;
      update();
    };

    win._cleanup = () => clearInterval(interval);
    update();
  }

  /* FILES */

  if (id === "files") {
    $("#filePicker").onchange = () => {
      const list = $("#fileList");
      list.innerHTML = "";

      Array.from($("#filePicker").files).forEach(file => {
        const row = document.createElement("p");
        row.textContent =
          `${file.name} (${Math.round(file.size / 1024)} KB)`;

        list.appendChild(row);
      });
    };
  }

  /* SNAKE */

  if (id === "snake") {
    const canvas = $("#snakeCanvas");
    const ctx = canvas.getContext("2d");

    let snake;
    let food;
    let direction;
    let score;
    let timer;
    let active;

    function reset() {
      clearInterval(timer);

      snake = [
        { x: 7, y: 7 },
        { x: 6, y: 7 },
        { x: 5, y: 7 }
      ];

      food = { x: 12, y: 10 };
      direction = { x: 1, y: 0 };
      score = 0;
      active = true;

      $("#snakeScore").textContent = "Score: 0";
      draw();

      timer = setInterval(step, 130);
    }

    function draw() {
      ctx.fillStyle = "#171525";
      ctx.fillRect(0, 0, 300, 300);

      ctx.fillStyle = "#8064e9";

      snake.forEach(point => {
        ctx.fillRect(point.x * 15, point.y * 15, 13, 13);
      });

      ctx.fillStyle = "#ff6b8a";
      ctx.fillRect(food.x * 15, food.y * 15, 13, 13);
    }

    function step() {
      if (!active) return;

      const head = {
        x: snake[0].x + direction.x,
        y: snake[0].y + direction.y
      };

      if (
        head.x < 0 || head.x >= 20 ||
        head.y < 0 || head.y >= 20 ||
        snake.some(point => point.x === head.x && point.y === head.y)
      ) {
        active = false;
        clearInterval(timer);
        $("#snakeScore").textContent = `Game over! Score: ${score}`;
        return;
      }

      snake.unshift(head);

      if (head.x === food.x && head.y === food.y) {
        score++;
        $("#snakeScore").textContent = `Score: ${score}`;

        do {
          food = {
            x: Math.floor(Math.random() * 20),
            y: Math.floor(Math.random() * 20)
          };
        } while (snake.some(point => point.x === food.x && point.y === food.y));
      } else {
        snake.pop();
      }

      draw();
    }

    function key(event) {
      const dirs = {
        ArrowUp: { x: 0, y: -1 },
        ArrowDown: { x: 0, y: 1 },
        ArrowLeft: { x: -1, y: 0 },
        ArrowRight: { x: 1, y: 0 }
      };

      if (!active || !dirs[event.key]) return;

      event.preventDefault();

      const next = dirs[event.key];

      if (
        next.x !== -direction.x ||
        next.y !== -direction.y
      ) {
        direction = next;
      }
    }

    window.addEventListener("keydown", key);
    $("#startSnake").onclick = reset;

    win._cleanup = () => {
      clearInterval(timer);
      window.removeEventListener("keydown", key);
    };

    reset();
  }
}

/* INITIALIZE NEXOS */

loadWallpaper();
renderDesktopApps();
updateLockClock();

setInterval(updateLockClock, 1000);

if (profile && lockCredential) {
  showLockScreen();
} else {
  showSetupScreen();
}
