import { useEffect, useState, useRef } from 'react';
import { getEngines, getHistory, search, clearHistory } from './api.js';
import { loadBookmarks, saveBookmarks, loadFavorites, saveFavorites, genId } from './storage.js';

export default function App() {
  const [engines, setEngines] = useState([]);
  const [engineKey, setEngineKey] = useState('');
  const [query, setQuery] = useState('');
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [resultUrl, setResultUrl] = useState('');
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  // 书签栏（常驻）与收藏面板
  const [bookmarks, setBookmarks] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [favOpen, setFavOpen] = useState(false); // 收藏面板开关
  const [view, setView] = useState('home');

  // 自动更新状态
  const [updateInfo, setUpdateInfo] = useState(null); // 发现新版本
  const [updateProgress, setUpdateProgress] = useState(null); // 下载进度
  const [updateReady, setUpdateReady] = useState(false); // 下载完成可安装
  const [updateError, setUpdateError] = useState('');

  const current = engines.find((e) => e.key === engineKey);

  const loadHistory = () => getHistory().then(setHistory).catch(() => {});

  useEffect(() => {
    Promise.all([getEngines(), getHistory()])
      .then(([list, hist]) => {
        setEngines(list);
        if (list.length) setEngineKey((k) => k || list[0].key);
        setHistory(hist);
      })
      .catch((e) => setError(`加载失败：${e.message}`))
      .finally(() => setLoading(false));

    // 加载本地书签/收藏
    setBookmarks(loadBookmarks());
    setFavorites(loadFavorites());

    // 监听自动更新事件（仅 Electron 环境）
    if (window.ELECTRON?.isElectron) {
      const off = window.ELECTRON.onUpdateEvent((evt) => {
        switch (evt.type) {
          case 'available':
            setUpdateInfo({ version: evt.version });
            setUpdateError('');
            break;
          case 'not-available':
            // 已是最新，静默
            break;
          case 'progress':
            setUpdateProgress({ percent: evt.percent, transferred: evt.transferred, total: evt.total });
            break;
          case 'downloaded':
            setUpdateReady(true);
            setUpdateProgress(null);
            setUpdateInfo({ version: evt.version });
            break;
          case 'error':
            setUpdateError(evt.message || '更新失败');
            break;
          default:
            break;
        }
      });
      return () => off && off();
    }
  }, []);

  // 执行搜索
  const doSearch = async (q) => {
    const kw = (q ?? query).trim();
    if (!kw || !engineKey) return;
    setSearching(true);
    setError('');
    try {
      const { url } = await search(kw, engineKey);
      setQuery(kw);
      await loadHistory();
      setResultUrl(url);
      setView('result');
    } catch (err) {
      setError(`搜索失败：${err.message}`);
    } finally {
      setSearching(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    doSearch(query);
  };

  const handleClear = async () => {
    if (!window.confirm('确定清空全部搜索历史？')) return;
    try {
      await clearHistory();
      setHistory([]);
    } catch (err) {
      setError(`清空失败：${err.message}`);
    }
  };

  const switchEngine = (key) => {
    setEngineKey(key);
    inputRef.current?.focus();
  };

  // 打开链接（书签/收藏）
  const openUrl = (url) => {
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  // ===== 更新操作 =====
  const startDownload = async () => {
    setUpdateError('');
    if (window.ELECTRON?.isElectron) {
      await window.ELECTRON.downloadUpdate();
    }
  };
  const installUpdate = () => {
    if (window.ELECTRON?.isElectron) {
      window.ELECTRON.installUpdate();
    }
  };
  const dismissUpdate = () => {
    setUpdateInfo(null);
    setUpdateProgress(null);
    setUpdateReady(false);
    setUpdateError('');
  };

  // ===== 书签栏操作 =====
  const addBookmark = () => {
    const url = window.prompt('输入书签网址（如 https://www.example.com）：');
    if (!url) return;
    const title = window.prompt('输入书签名称（可留空，默认取网址）：') || url;
    const next = [...bookmarks, { id: genId('bm'), title, url }];
    setBookmarks(next);
    saveBookmarks(next);
  };

  const removeBookmark = (id) => {
    const next = bookmarks.filter((b) => b.id !== id);
    setBookmarks(next);
    saveBookmarks(next);
  };

  // ===== 收藏面板操作 =====
  const addFavorite = () => {
    const url = window.prompt('输入收藏网址（如 https://www.example.com）：');
    if (!url) return;
    const title = window.prompt('输入收藏名称（可留空，默认取网址）：') || url;
    const next = [...favorites, { id: genId('fav'), title, url }];
    setFavorites(next);
    saveFavorites(next);
  };

  const removeFavorite = (id) => {
    const next = favorites.filter((f) => f.id !== id);
    setFavorites(next);
    saveFavorites(next);
  };

  return (
    <div className="app">
      {/* 顶部工具栏 */}
      <header className="topbar">
        <div className="brand">
          <span className="brand-logo" style={{ background: current?.color || '#4f46e5' }}>
            {current?.icon || '?'}
          </span>
          <span className="brand-name">引擎浏览器</span>
        </div>

        {/* 引擎切换按钮 */}
        <div className="engine-switch">
          <span className="switch-label">引擎</span>
          <div className="engine-btns">
            {loading ? (
              <span className="muted">加载中…</span>
            ) : (
              engines.map((e) => (
                <button
                  key={e.key}
                  className={`engine-btn ${e.key === engineKey ? 'active' : ''}`}
                  onClick={() => switchEngine(e.key)}
                  title={`切换到 ${e.name}`}
                  style={{ '--engine-color': e.color }}
                >
                  <span className="engine-dot">{e.icon}</span>
                  <span className="engine-name">{e.name}</span>
                </button>
              ))
            )}
          </div>
        </div>

        {/* 收藏按钮（对标 Edge 星标） */}
        <button
          className={`favorite-btn ${favOpen ? 'active' : ''}`}
          onClick={() => setFavOpen((v) => !v)}
          title="收藏"
        >
          <span className="star">★</span>
          <span className="fav-count">{favorites.length}</span>
        </button>
      </header>

      {/* 更新提示条 */}
      {(updateInfo || updateReady || updateProgress || updateError) && (
        <div className="update-bar">
          {updateError ? (
            <>
              <span className="update-text">更新出错：{updateError}</span>
              <button className="update-dismiss" onClick={dismissUpdate}>关闭</button>
            </>
          ) : updateReady ? (
            <>
              <span className="update-text">新版本已下载完成，重启即可更新</span>
              <button className="update-action" onClick={installUpdate}>立即重启更新</button>
              <button className="update-dismiss" onClick={dismissUpdate}>稍后</button>
            </>
          ) : updateProgress ? (
            <>
              <span className="update-text">正在下载更新… {Math.round(updateProgress.percent)}%</span>
              <div className="update-progress-track">
                <div className="update-progress-fill" style={{ width: `${updateProgress.percent}%` }} />
              </div>
            </>
          ) : updateInfo ? (
            <>
              <span className="update-text">发现新版本 v{updateInfo.version}，是否下载更新？</span>
              <button className="update-action" onClick={startDownload}>下载更新</button>
              <button className="update-dismiss" onClick={dismissUpdate}>忽略</button>
            </>
          ) : null}
        </div>
      )}

      {/* 书签栏（常驻） */}
      <nav className="bookmarks-bar">
        <div className="bookmarks-list">
          {bookmarks.map((b) => (
            <div key={b.id} className="bookmark-item">
              <button
                className="bookmark-link"
                onClick={() => openUrl(b.url)}
                title={b.url}
              >
                <span className="bookmark-favicon">🌐</span>
                <span className="bookmark-title">{b.title}</span>
              </button>
              <button
                className="bookmark-remove"
                onClick={() => removeBookmark(b.id)}
                title="删除书签"
              >
                ×
              </button>
            </div>
          ))}
          <button className="bookmark-add" onClick={addBookmark} title="添加书签">
            +
          </button>
        </div>
      </nav>

      {/* 收藏面板（弹窗式，对标 Edge 收藏侧栏） */}
      {favOpen && (
        <div className="favorites-panel">
          <div className="favorites-head">
            <span className="favorites-title">收藏夹</span>
            <div className="favorites-actions">
              <button className="fav-add-btn" onClick={addFavorite}>+ 添加收藏</button>
              <button className="fav-close" onClick={() => setFavOpen(false)}>×</button>
            </div>
          </div>
          {favorites.length === 0 ? (
            <p className="muted">暂无收藏，点击「添加收藏」</p>
          ) : (
            <ul className="favorites-list">
              {favorites.map((f) => (
                <li key={f.id} className="favorite-item">
                  <button
                    className="favorite-link"
                    onClick={() => openUrl(f.url)}
                    title={f.url}
                  >
                    <span className="bookmark-favicon">⭐</span>
                    <span className="favorite-title">{f.title}</span>
                    <span className="favorite-url">{f.url}</span>
                  </button>
                  <button
                    className="bookmark-remove"
                    onClick={() => removeFavorite(f.id)}
                    title="删除收藏"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {view === 'home' ? (
        <main className="home">
          <h1 className="logo">引擎浏览器</h1>
          <p className="tagline">切换搜索引擎，一次输入，全网可达</p>

          <form className="search-box" onSubmit={handleSubmit}>
            <div className="search-input-row">
              <span className="search-engine-badge" style={{ background: current?.color || '#4f46e5' }}>
                {current?.icon || '?'}
              </span>
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`在 ${current?.name || '引擎'} 中搜索…`}
                aria-label="搜索框"
                autoFocus
              />
              <button type="submit" className="search-btn" disabled={searching || !query.trim()}>
                {searching ? '搜索中…' : '搜索'}
              </button>
            </div>
          </form>

          {error && <p className="error">{error}</p>}

          <section className="history">
            <div className="history-head">
              <h2>搜索历史</h2>
              {history.length > 0 && (
                <button className="link-btn" onClick={handleClear}>清空</button>
              )}
            </div>
            {history.length === 0 ? (
              <p className="muted">暂无记录，试试上方的搜索框</p>
            ) : (
              <ul>
                {history.map((h) => (
                  <li key={h.id}>
                    <button
                      className="history-item"
                      onClick={() => doSearch(h.query)}
                      title={`重新搜索「${h.query}」`}
                    >
                      <span className="h-engine">{h.engine_key}</span>
                      <span className="h-query">{h.query}</span>
                      <time>{h.created_at}</time>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </main>
      ) : (
        <main className="result-view">
          <div className="result-toolbar">
            <button className="back-btn" onClick={() => setView('home')}>← 返回</button>
            <span className="result-engine" style={{ background: current?.color || '#4f46e5' }}>
              {current?.icon || '?'} {current?.name}
            </span>
            <span className="result-query" title={query}>{query}</span>
            <a className="open-external" href={resultUrl} target="_blank" rel="noopener noreferrer">
              在浏览器中打开 ↗
            </a>
          </div>

          <div className="result-frame">
            {typeof window !== 'undefined' && window.ELECTRON?.isElectron ? (
              <webview src={resultUrl} className="webview-frame" />
            ) : (
              <iframe src={resultUrl} className="iframe-frame" title="搜索结果" />
            )}
          </div>
        </main>
      )}

      <footer className="footer">全栈骨架 v0.1 · React + FastAPI + SQL Server</footer>
    </div>
  );
}
