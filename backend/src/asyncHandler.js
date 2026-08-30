// asyncHandler：包装 async 路由处理器，捕获异常统一交给错误中间件，
// 消除 "async 路由抛错导致请求永久挂起" 的整类风险（Express 4 不会自动捕获 async 错误）。
// 用法：router.post('/x', auth, ah(async (req, res) => { ... }))
export function ah(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export default ah;
