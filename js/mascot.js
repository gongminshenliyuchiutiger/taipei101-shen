/**
 * 左下角可自由拖曳霓虹吉祥物模組
 * 支援滑鼠與觸控自由移動到畫面任意角落，並於點擊時展現可愛臺北101互動
 */

import { audioEngine } from './audio.js';

const MASCOT_QUOTES = [
  '歡迎來到 Taipei101Shen！把我拖去塔旁邊一起看跨年煙火吧！',
  '點一點臺北101 的八節塔身，幫大樓掛滿閃亮裝飾喔！',
  '試著點一下最高處的 101 塔尖，會觸發 360 度塔身煙火大秀！',
  '按一下「放天燈許願」，把你的心願寫在 3D 發光天燈上飛向夜空吧！',
  '按一下「阻尼寶寶」，可愛的金色風阻尼球會來廣場陪你跨年！',
  '快樂鯉魚秋老虎祝你今年節節高升、好運爆棚！',
  '懸停在我身上會開啟信義夜景霓虹發光模式喔！'
];

export function initMascot() {
  const widget = document.getElementById('mascot-widget');
  const bubble = document.getElementById('mascot-bubble');
  const bubbleText = document.getElementById('mascot-bubble-text');
  if (!widget) return;

  let isPointerDown = false;
  let hasMoved = false;
  let startX = 0;
  let startY = 0;
  let origLeft = 0;
  let origTop = 0;
  let bubbleTimer = null;
  let quoteIdx = 0;

  /** 將吉祥物位置鎖定在視窗可視範圍內 */
  function clampPosition(left, top) {
    const rect = widget.getBoundingClientRect();
    const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
    const maxTop = Math.max(8, window.innerHeight - rect.height - 8);
    return {
      left: Math.min(Math.max(8, left), maxLeft),
      top: Math.min(Math.max(8, top), maxTop)
    };
  }

  function showBubble(text) {
    if (!bubble || !bubbleText) return;
    bubbleText.textContent = text;
    bubble.classList.remove('hidden');
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => {
      bubble.classList.add('hidden');
    }, 3400);
  }

  widget.addEventListener('pointerdown', (e) => {
    // 僅處理主按鍵或觸控
    if (e.button !== undefined && e.button !== 0) return;

    isPointerDown = true;
    hasMoved = false;
    widget.setPointerCapture(e.pointerId);

    const rect = widget.getBoundingClientRect();
    startX = e.clientX;
    startY = e.clientY;
    origLeft = rect.left;
    origTop = rect.top;

    // 改用 left / top 定位，解除原本 bottom 錨點，讓拖曳能到任意處
    widget.style.left = `${origLeft}px`;
    widget.style.top = `${origTop}px`;
    widget.style.bottom = 'auto';
    widget.style.right = 'auto';
    widget.classList.add('dragging');
  });

  widget.addEventListener('pointermove', (e) => {
    if (!isPointerDown) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    if (Math.hypot(dx, dy) > 4) {
      hasMoved = true;
    }

    const pos = clampPosition(origLeft + dx, origTop + dy);
    widget.style.left = `${pos.left}px`;
    widget.style.top = `${pos.top}px`;
  });

  function endDrag(e) {
    if (!isPointerDown) return;
    isPointerDown = false;
    widget.classList.remove('dragging');
    try {
      widget.releasePointerCapture(e.pointerId);
    } catch (_) {
      // 忽略未捕獲狀態
    }

    // 若沒有明顯拖曳，視為點擊互動
    if (!hasMoved) {
      audioEngine.playMascotPop();
      widget.classList.add('neon-active');
      showBubble(MASCOT_QUOTES[quoteIdx]);
      quoteIdx = (quoteIdx + 1) % MASCOT_QUOTES.length;
      setTimeout(() => widget.classList.remove('neon-active'), 1100);
    }
  }

  widget.addEventListener('pointerup', endDrag);
  widget.addEventListener('pointercancel', endDrag);

  // 視窗尺寸改變時，若已經拖曳過就確保不超出邊界
  window.addEventListener('resize', () => {
    if (widget.style.top && widget.style.top !== 'auto') {
      const rect = widget.getBoundingClientRect();
      const pos = clampPosition(rect.left, rect.top);
      widget.style.left = `${pos.left}px`;
      widget.style.top = `${pos.top}px`;
    }
  });
}

/** 將吉祥物重置回左下角預設位置 */
export function resetMascotPosition() {
  const widget = document.getElementById('mascot-widget');
  const bubble = document.getElementById('mascot-bubble');
  if (!widget) return;
  widget.style.left = '';
  widget.style.top = '';
  widget.style.bottom = '';
  widget.style.right = '';
  bubble?.classList.add('hidden');
}
