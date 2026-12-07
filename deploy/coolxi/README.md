# 自部署 `coolxi-tech/deltaforce` 每日密码与物价主数据源

> 本配置基于开源项目 [`coolxi-tech/deltaforce`](https://github.com/coolxi-tech/deltaforce)（**CC BY-NC-SA 4.0** 非商用协议），仅供「骇爪小麦」非盈利个人/粉丝学习自托管使用。

## 一键启动（需本地已安装 Docker）

```bash
cd deploy/coolxi
docker compose up -d
```

首次启动会自动通过 Composer 拉取 `coolxitech/deltaforce` 并监听在 `http://127.0.0.1:8000`（仅绑定本机回环地址，不对外网暴露）。

## 接入「骇爪小麦」桌宠

1. 等待约 1~2 分钟初始化完成，可验证接口是否就绪：
   ```bash
   curl http://127.0.0.1:8000/game/password
   ```
2. 打开「骇爪小麦」右侧面板 → **设置合规** → **实时情报数据源**。
3. 将 **自部署 coolxi API 主源地址** 填写为：
   ```
   http://127.0.0.1:8000
   ```
4. 返回 **实时情报 → 每日密码** 点击刷新，即可开启 **coolxi + eleven + tmini 三源交叉核验**，并解锁实时交易行物价同步。

## 停止与卸载

```bash
docker compose down        # 停止服务（保留数据卷）
docker compose down -v     # 停止并清理容器与缓存卷
```
