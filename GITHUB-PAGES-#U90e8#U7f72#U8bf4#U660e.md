# OKComputer 2.0 · GitHub Pages 静态版

此版本针对仓库 `imsirius0616-lang/pospos2.0` 配置。

## 已完成的静态化调整

- Vite `base` 设置为 `/pospos2.0/`。
- 构建输出目录改为 `dist/`。
- 构建命令仅执行 `vite build`，不再打包 Node.js API 服务。
- 首页不再强制调用服务端登录接口。
- 移除首页云同步组件。
- 移除入口处的 tRPC Provider。
- React Router 使用 Vite 的 `BASE_URL` 作为 basename。
- 新增 GitHub Actions 工作流：推送到 `main` 后自动构建并部署。

## 部署步骤

1. 将本文件夹内的全部内容上传并提交到仓库 `imsirius0616-lang/pospos2.0` 的 `main` 分支（允许覆盖同名文件）。
2. 打开仓库 Settings → Pages。
3. 在 Build and deployment 的 Source 中选择 **GitHub Actions**。
4. 打开 Actions 标签页，等待 `Deploy to GitHub Pages` 工作流完成。
5. 网站地址为：<https://imsirius0616-lang.github.io/pospos2.0/>

## 数据说明

此静态版不提供服务端账号、跨设备云同步或数据库 API。应用数据保存在当前浏览器的 localStorage 中。
清除浏览器站点数据、切换浏览器或设备不会自动同步数据。建议定期使用应用内的数据导出功能（如果该功能在当前版本提供）。

## 重要

该版本保留原项目中的 `api/`、`db/` 等源文件，但 GitHub Pages 不会运行它们。静态部署只发布 Vite 构建出的 `dist/` 内容。
