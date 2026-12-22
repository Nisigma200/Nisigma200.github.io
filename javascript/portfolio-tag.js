document.addEventListener("DOMContentLoaded", () => {
    const tagDialogBtn = document.getElementById("tag-dialog-btn");
    const tagDialog = document.getElementById("tag-dialog");
    const tagDialogOptions = document.getElementById("tag-dialog-options");
    const closeTagDialogBtn = document.getElementById("close-tag-dialog");
    const currentTagLabel = document.getElementById("current-tag-label");

    const sortDialogBtn = document.getElementById("sort-dialog-btn");
    const sortDialog = document.getElementById("sort-dialog");
    const closeSortDialogBtn = document.getElementById("close-sort-dialog");
    const currentSortLabel = document.getElementById("current-sort-label");

    const filterButtons = document.querySelectorAll("#filter-buttons .filter-btn");
    const cards = Array.from(document.querySelectorAll(".card-grid .card-blog-a"));
    const cardGrid = document.querySelector(".card-grid");

    // カテゴリはフィルタボタンの data-target から取得する（ボタンがない場合のフォールバック）
    const domCategories = [...new Set(Array.from(filterButtons, (btn) => btn.dataset.target).filter(Boolean))];
    const categoryValues = domCategories.length > 0
        ? domCategories
        : ["all", "dev", "design", "calligraphy"];

    const getTagName = (el) => el.getAttribute("data-tag") || el.textContent.trim();

    // 絞り込みのたびに DOM を読み直さないよう、カードごとのカテゴリ・タグを初期化時に保持する
    const cardData = new Map(cards.map((card) => [card, {
        categories: card.dataset.tags ? card.dataset.tags.split(",") : [],
        tags: Array.from(card.querySelectorAll(".card-tags .tag-label"), getTagName),
    }]));

    const urlParams = new URLSearchParams(window.location.search);
    const initialCategory = urlParams.get("category");
    const initialTag = urlParams.get("tag");

    let currentFilter = initialCategory && categoryValues.includes(initialCategory.toLowerCase()) ? initialCategory : "all";
    let currentTag = initialTag || "";
    let currentSort = "desc"; // desc: 新しい順, asc: 古い順

    // 条件に一致するボタンだけに active を付ける
    const syncActive = (buttons, isActive) => {
        buttons.forEach((btn) => btn.classList.toggle("active", isActive(btn)));
    };

    if (currentFilter !== "all") {
        syncActive(filterButtons, (btn) => btn.dataset.target === currentFilter);
    }

    // タグダイアログの選択肢は _data/tags.yml の定義順でサーバー側に描画済み。
    // 描画されていない場合だけ、カードから生成する（カテゴリ名はタグとして扱わない）
    if (tagDialogOptions && !tagDialogOptions.querySelector('.tag-option-btn[data-value]:not([data-value=""])')) {
        const allTags = new Set();
        cards.forEach((card) => {
            cardData.get(card).tags.forEach((tagName) => {
                if (tagName && !categoryValues.includes(tagName.toLowerCase())) {
                    allTags.add(tagName);
                }
            });
        });

        allTags.forEach((tag) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "tag-option-btn";
            btn.classList.toggle("active", tag === currentTag);
            btn.dataset.value = tag;
            btn.textContent = tag;
            tagDialogOptions.appendChild(btn);
        });

        if (currentTag && currentTagLabel) {
            currentTagLabel.textContent = currentTag;
        }
    }

    if (currentTag) {
        document.querySelectorAll(".tag-option-btn").forEach((btn) => {
            btn.classList.toggle("active", btn.dataset.value === currentTag);
        });
        if (currentTagLabel) {
            currentTagLabel.textContent = currentTag;
        }
    }

    const tagOptionBtns = document.querySelectorAll(".tag-option-btn");
    const sortOptionBtns = document.querySelectorAll(".sort-option-btn");

    function updateURLParams() {
        const params = new URLSearchParams();
        if (currentFilter && currentFilter !== "all") {
            params.set("category", currentFilter);
        }
        if (currentTag) {
            params.set("tag", currentTag);
        }
        const queryString = params.toString();
        const newUrl = queryString ? `${window.location.pathname}?${queryString}` : window.location.pathname;
        window.history.replaceState(null, "", newUrl);
    }

    // 起動ボタンで開閉を切り替え、開くときはもう一方のダイアログを閉じる
    const setupDialog = (btn, dialog, closeBtn, otherDialog) => {
        if (btn && dialog) {
            btn.addEventListener("click", () => {
                if (otherDialog?.open) {
                    otherDialog.close();
                }
                if (dialog.open) {
                    dialog.close();
                } else {
                    dialog.show();
                }
            });
        }
        if (closeBtn && dialog) {
            closeBtn.addEventListener("click", () => dialog.close());
        }
    };
    setupDialog(tagDialogBtn, tagDialog, closeTagDialogBtn, sortDialog);
    setupDialog(sortDialogBtn, sortDialog, closeSortDialogBtn, tagDialog);

    // ダイアログ外のクリックで閉じる
    document.addEventListener("click", (e) => {
        if (tagDialog?.open && !tagDialog.contains(e.target) && !tagDialogBtn?.contains(e.target)) {
            tagDialog.close();
        }
        if (sortDialog?.open && !sortDialog.contains(e.target) && !sortDialogBtn?.contains(e.target)) {
            sortDialog.close();
        }
    });

    // 絞り込み・並び替えのカードアニメーション。
    // CSS transitionではなくWeb Animations APIで動かす。transition方式は、
    // カード側のtransition・transition-delay・hoverのtransformや
    // 「視差効果を減らす」設定の影響を受けて動かない場合があるため。
    // 動きは3種類:
    //   消えるカード   … その場でフェードアウトしてからレイアウトから外す
    //   残るカード     … FLIPで移動前位置から本来の位置へ滑らかに移動
    //   現れるカード   … フェード＋下からのスライドイン（少しずつ遅らせる）
    // アニメーション中は .is-filtering でカード側CSS transitionを止め、
    // 幅・マージンのtransitionによるレイアウトの跳ねを防ぐ。
    const LEAVE_MS = 240;
    const MOVE_MS = 600;
    const ENTER_MS = 550;
    const ENTER_STAGGER_MS = 70;
    const EASE_OUT = "cubic-bezier(.22, .61, .36, 1)";

    let cardAnimations = [];
    let filterTimer = null;
    let filterGeneration = 0;

    const cancelCardAnimations = () => {
        if (filterTimer !== null) {
            clearTimeout(filterTimer);
            filterTimer = null;
        }
        cardAnimations.forEach((animation) => animation.cancel());
        cardAnimations = [];
        cards.forEach((card) => {
            card.style.zIndex = "";
        });
    };

    const isTargetVisible = (card) => {
        const { categories, tags } = cardData.get(card);
        const matchFilter = currentFilter === "all" || categories.includes(currentFilter);
        const matchTag = currentTag === "" || tags.includes(currentTag);
        return matchFilter && matchTag;
    };

    // クラス切り替えと並び替えを反映し、残るカードの移動と現れるカードの
    // 登場をアニメーションする。stayingRects は切り替え前の残るカードの位置。
    const applyDisplay = (animate, stayingRects, generation) => {
        const enteringCards = animate
            ? cards.filter((card) => card.classList.contains("is-hidden") && isTargetVisible(card))
            : [];

        cards.forEach((card) => {
            const visible = isTargetVisible(card);
            card.classList.toggle("is-hidden", !visible);
            card.classList.toggle("is-visible", visible);
        });

        // 表示中のカードだけを日付で並び替え、DOM の順序に反映する
        const visibleCards = cards.filter((card) => !card.classList.contains("is-hidden"));
        visibleCards.sort((a, b) => {
            const dateA = new Date(a.dataset.date);
            const dateB = new Date(b.dataset.date);
            return currentSort === "asc" ? dateA - dateB : dateB - dateA;
        });
        visibleCards.forEach((card) => cardGrid.appendChild(card));

        updateURLParams();

        if (!animate) {
            cardGrid.classList.remove("is-filtering");
            return;
        }

        // 残るカード: 移動前の位置から本来の位置へ
        visibleCards.forEach((card) => {
            const first = stayingRects.get(card);
            if (!first) {
                return;
            }
            const last = card.getBoundingClientRect();
            const dx = first.left - last.left;
            const dy = first.top - last.top;
            if (dx === 0 && dy === 0) {
                return;
            }
            card.style.zIndex = "1";
            const animation = card.animate(
                [
                    { transform: `translate(${dx}px, ${dy}px)` },
                    { transform: "translateY(0) scale(1)" },
                ],
                { duration: MOVE_MS, easing: EASE_OUT }
            );
            cardAnimations.push(animation);
            animation.finished
                .catch(() => {})
                .finally(() => {
                    card.style.zIndex = "";
                });
        });

        // 現れるカード: フェード＋スライドインを少しずつ遅らせて
        enteringCards.forEach((card, index) => {
            const animation = card.animate(
                [
                    { opacity: 0, transform: "translateY(28px) scale(.97)", filter: "blur(6px)" },
                    { opacity: 1, transform: "translateY(0) scale(1)", filter: "blur(0)" },
                ],
                {
                    duration: ENTER_MS,
                    delay: index * ENTER_STAGGER_MS,
                    easing: EASE_OUT,
                    fill: "backwards",
                }
            );
            cardAnimations.push(animation);
        });

        // 全アニメーション終了後にカード側CSS transitionを戻す
        const totalMs = Math.max(
            MOVE_MS,
            ENTER_MS + Math.max(0, enteringCards.length - 1) * ENTER_STAGGER_MS
        );
        filterTimer = setTimeout(() => {
            if (generation === filterGeneration) {
                // fill:forwards の退場アニメーションが残ると、次に現れたときに
                // opacity:0 が再適用されてしまうため、ここで全て打ち切る
                cardAnimations.forEach((animation) => animation.cancel());
                cardAnimations = [];
                cardGrid.classList.remove("is-filtering");
            }
        }, totalMs + 50);
    };

    function updateDisplay(animate = true) {
        const generation = ++filterGeneration;
        // 前回のアニメーション途中なら打ち切る（レイアウトは現在のDOMのまま）
        cancelCardAnimations();

        if (!animate) {
            applyDisplay(false, new Map(), generation);
            return;
        }

        cardGrid.classList.add("is-filtering");

        const leavingCards = cards.filter(
            (card) => !card.classList.contains("is-hidden") && !isTargetVisible(card)
        );
        const stayingRects = new Map(
            cards
                .filter((card) => !card.classList.contains("is-hidden") && isTargetVisible(card))
                .map((card) => [card, card.getBoundingClientRect()])
        );

        if (leavingCards.length === 0) {
            applyDisplay(true, stayingRects, generation);
            return;
        }

        // 消えるカードをその場でフェードアウトさせてからレイアウトを詰める。
        // 先にレイアウトから外すと、残るカードが一瞬で移動してしまう。
        leavingCards.forEach((card) => {
            const animation = card.animate(
                [
                    { opacity: 1, transform: "translateY(0) scale(1)", filter: "blur(0)" },
                    { opacity: 0, transform: "translateY(16px) scale(.96)", filter: "blur(6px)" },
                ],
                { duration: LEAVE_MS, easing: "ease-in", fill: "forwards" }
            );
            cardAnimations.push(animation);
        });

        filterTimer = setTimeout(() => {
            if (generation === filterGeneration) {
                // 退場中にスクロールしていた場合に備え、残るカードの位置を測り直す
                const rects = new Map(
                    cards
                        .filter((card) => !card.classList.contains("is-hidden") && isTargetVisible(card))
                        .map((card) => [card, card.getBoundingClientRect()])
                );
                applyDisplay(true, rects, generation);
            }
        }, LEAVE_MS + 10);
    }

    filterButtons.forEach((btn) => {
        btn.addEventListener("click", () => {
            syncActive(filterButtons, (b) => b === btn);
            currentFilter = btn.dataset.target;
            updateDisplay();
        });
    });

    tagOptionBtns.forEach((btn) => {
        btn.addEventListener("click", () => {
            syncActive(tagOptionBtns, (b) => b === btn);
            currentTag = btn.dataset.value;
            if (currentTagLabel) {
                currentTagLabel.textContent = currentTag === "" ? "すべてのタグ" : currentTag;
            }
            tagDialog?.close();
            updateDisplay();
        });
    });

    sortOptionBtns.forEach((btn) => {
        btn.addEventListener("click", () => {
            syncActive(sortOptionBtns, (b) => b === btn);
            currentSort = btn.dataset.value;
            if (currentSortLabel) {
                currentSortLabel.textContent = currentSort === "asc" ? "古い順" : "新しい順";
            }
            sortDialog?.close();
            updateDisplay();
        });
    });

    // カード内のカテゴリ・タグの直接クリック
    document.addEventListener("click", (e) => {
        const clickableFilter = e.target.closest(".card-filters .clickable-tag");
        const clickableTag = e.target.closest(".card-tags .clickable-tag");

        if (clickableFilter) {
            e.preventDefault();
            e.stopPropagation();
            const filterValue = getTagName(clickableFilter);
            currentFilter = filterValue;
            syncActive(filterButtons, (btn) => btn.dataset.target === filterValue);
            updateDisplay();
        } else if (clickableTag) {
            e.preventDefault();
            e.stopPropagation();
            const tagValue = getTagName(clickableTag);
            // カテゴリ名はタグとして扱わない
            if (categoryValues.includes(tagValue.toLowerCase())) {
                return;
            }
            currentTag = tagValue;
            syncActive(tagOptionBtns, (btn) => btn.dataset.value === tagValue);
            if (currentTagLabel) {
                currentTagLabel.textContent = tagValue;
            }
            updateDisplay();
        }
    });

    // 初期表示: URLパラメータで絞り込みが指定されている場合は、ボタン操作時と
    // 同じWeb Animations APIの滑らかな移動で反映する。アニメーションなしで
    // クラスだけ切り替えると、カード側CSS transition（旧方式）が効いてしまう。
    // 指定がない場合は全件表示のままなのでアニメーション不要。
    updateDisplay(currentFilter !== "all" || currentTag !== "");
});

// 表示切替（グリッド／リスト）。選択は localStorage に保存し、次回も引き継ぐ。
// 絞り込み側とは DOM のクラス（is-list）を通じてだけ連携する。
document.addEventListener("DOMContentLoaded", () => {
    const cardGrid = document.querySelector(".card-grid");
    const viewButtons = document.querySelectorAll(".view-btn");
    function applyView(view) {
        if (!cardGrid) return;
        cardGrid.classList.toggle("is-list", view === "list");
        viewButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === view)));
        try { localStorage.setItem("portfolio-view", view); } catch (e) { /* 保存できない環境ではその場限り */ }
    }
    let savedView = "grid";
    try { savedView = localStorage.getItem("portfolio-view") || "grid"; } catch (e) { /* 既定はグリッド */ }
    applyView(savedView === "list" ? "list" : "grid");
    viewButtons.forEach((btn) => btn.addEventListener("click", () => applyView(btn.dataset.view)));
});
