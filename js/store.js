// 极简的数据刷新机制：任何写入之后调用 invalidate()，所有 useQuery 都会重新读取。
import { useState, useEffect } from "../vendor/preact-htm.js";

let version = 0;
const listeners = new Set();

export function invalidate() {
  version++;
  listeners.forEach((f) => f(version));
}

/** 读取数据；重新读取期间保留旧数据，避免页面闪烁。出错时返回 { error }。 */
export function useQuery(fn, deps = []) {
  const [v, setV] = useState(version);
  const [data, setData] = useState(null);
  useEffect(() => {
    listeners.add(setV);
    return () => listeners.delete(setV);
  }, []);
  useEffect(() => {
    let live = true;
    fn()
      .then((d) => live && setData(d))
      .catch((e) => {
        console.error(e);
        if (live) setData((old) => old ?? { error: e.message || String(e) });
      });
    return () => {
      live = false;
    };
  }, [v, ...deps]);
  return data;
}
