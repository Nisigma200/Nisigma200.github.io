const sliderRange = document.getElementById("shodoSliderRange");
const sliderContainer = document.querySelector(".shodo-slider-container");

if (sliderRange && sliderContainer) {
    sliderRange.addEventListener("input", (event) => {
        sliderContainer.style.setProperty("--position", `${event.target.value}%`);
    });

    // トラック部分のクリックによる直接ジャンプを無効化し、ハンドルのドラッグ操作のみに制限する
    // （判定は common.js の window.isClickOnHandle を共有する）
    sliderRange.addEventListener("mousedown", (event) => {
        if (!window.isClickOnHandle(sliderRange, event.clientX)) {
            event.preventDefault();
        }
    });
}
