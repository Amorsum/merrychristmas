# Amorsum 圣诞工坊

项目根目录是 D:\learning\merrychristmas。源码位于 [work/potato-tree/dist](work/potato-tree/dist)，模型和音乐位于 [work/potato-tree/assets/v2](work/potato-tree/assets/v2)。请直接修改源码，构建时会重新生成 HTML。更多说明见 [开发文档](work/potato-tree/README.md)。

## 本地预览

在项目根目录打开 PowerShell。当前电脑已安装依赖，如果换电脑或缺少 node_modules，请先在 work\potato-tree 中运行 npm ci。

```powershell
Set-Location D:\learning\merrychristmas\work\potato-tree
npm.cmd run build
npm.cmd start
```

打开 http://127.0.0.1:5738/ 。修改后重新构建，再刷新预览。

## 验证和发布

在项目根目录执行以下命令可验证新版本，不会切换线上站点。

```powershell
Set-Location D:\learning\merrychristmas
python .\deploy.py --check
```

脚本通过当前电脑的 SSH 配置在云服务器临时目录验证网页、音乐和模型，并打开正式网站检查首页、3D 场景和挂件编辑器。默认运行也只会检查。不要把 SSH 私钥复制进项目。

确认要更新正式站点时执行以下命令。

```powershell
python .\deploy.py --publish
```

脚本重新构建、测试、比较文件并验证临时版本。没有变更时不会重启正式服务。有变更时会先在服务器 /var/backups/merrychristmas/ 备份，再更新站点和重启 merrychristmas-site。若源站启动或文件校验失败，脚本会恢复备份中的页面与服务程序。上线后会额外通过 Chrome 检查 https://merrychristmas.amorsum.top/ 。公网检查失败时应检查网络和 CDN 状态，不会仅因此回滚源站。

静态文件长期缓存。更新模型、音乐或 Worker 时请使用新文件名并同步修改代码引用，脚本保留线上旧文件以兼容已打开的页面。默认只部署网页、服务器入口程序和 assets/v2 中受支持的静态文件。测试素材、历史备份和本地依赖不发布。

依赖 Node.js、npm、Python 3、Chrome、OpenSSH 和当前电脑用户目录中已有的部署密钥。站点从云服务器 /var/www/merrychristmas/ 运行，本地保存文件不会自动修改正式站点。
