// 書道作品と釈文の比較スライダー（1ページに複数あってもそれぞれ動く）
document.querySelectorAll(".shodo-slider-container").forEach((sliderContainer) => {
    const sliderRange = sliderContainer.querySelector(".shodo-slider-range");
    if (!sliderRange) {
        return;
    }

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
});
