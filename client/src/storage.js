// 书签与收藏的本地存储层（localStorage 持久化）

const BOOKMARKS_KEY = 'engine_browser_bookmarks';
const FAVORITES_KEY = 'engine_browser_favorites';

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

// 默认书签（常驻书签栏）
const DEFAULT_BOOKMARKS = [
  { id: 'bm-1', title: '百度', url: 'https://www.baidu.com' },
  { id: 'bm-2', title: '必应', url: 'https://www.bing.com' },
  { id: 'bm-3', title: '知乎', url: 'https://www.zhihu.com' },
  { id: 'bm-4', title: 'B站', url: 'https://www.bilibili.com' },
];

// 默认收藏（收藏面板）
const DEFAULT_FAVORITES = [
  { id: 'fav-1', title: 'GitHub', url: 'https://github.com' },
  { id: 'fav-2', title: '掘金', url: 'https://juejin.cn' },
  { id: 'fav-3', title: '菜鸟教程', url: 'https://www.runoob.com' },
];

export function loadBookmarks() {
  return read(BOOKMARKS_KEY, DEFAULT_BOOKMARKS);
}

export function saveBookmarks(list) {
  write(BOOKMARKS_KEY, list);
}

export function loadFavorites() {
  return read(FAVORITES_KEY, DEFAULT_FAVORITES);
}

export function saveFavorites(list) {
  write(FAVORITES_KEY, list);
}

export function genId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}
