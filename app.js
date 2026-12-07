const menuToggle = document.querySelector(".menu-toggle");
const primaryNav = document.querySelector(".primary-nav");

menuToggle.addEventListener("click", () => {
  const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
  menuToggle.setAttribute("aria-expanded", String(!isOpen));
  primaryNav.classList.toggle("is-open", !isOpen);
});

primaryNav.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", () => {
    menuToggle.setAttribute("aria-expanded", "false");
    primaryNav.classList.remove("is-open");
  });
});

const toast = document.querySelector("#toast");
let toastTimer;

function showNotice(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 4200);
}

document.querySelectorAll("[data-notice]").forEach((button) => {
  button.addEventListener("click", () => showNotice(button.dataset.notice));
});

const glideSlider = document.querySelector("#glide-slider");
const glideMarker = document.querySelector("#glide-marker");
const glideNote = document.querySelector("#glide-note");

function updateGlide() {
  const value = Number(glideSlider.value);
  glideMarker.style.left = `${value}%`;
  glideNote.textContent = value < 34 ? "低音附近" : value > 66 ? "高音附近" : "中音附近";
}

glideSlider.addEventListener("input", updateGlide);
document.querySelector("#reset-glide").addEventListener("click", () => {
  glideSlider.value = "50";
  updateGlide();
});

const songFile = document.querySelector("#song-file");
const fileName = document.querySelector("#file-name");
songFile.addEventListener("change", () => {
  fileName.textContent = songFile.files.length
    ? `已選擇：${songFile.files[0].name}（僅顯示於此頁，未上傳）`
    : "音檔僅在此頁面顯示，不會上傳";
});

document.querySelector("#analyze-song").addEventListener("click", () => {
  const url = document.querySelector("#song-url").value.trim();
  const notice = document.querySelector("#song-notice");

  if (url && !/^https?:\/\//i.test(url)) {
    notice.textContent = "請輸入以 http:// 或 https:// 開頭的網址；目前不會傳送或分析連結。";
    return;
  }

  notice.textContent = url
    ? "已收到網址作為本頁示意輸入；歌曲分析尚未開放，連結不會傳送或分析。"
    : "先貼上影片網址或選擇音檔；目前尚未連接分析服務，資料不會上傳。";
});
