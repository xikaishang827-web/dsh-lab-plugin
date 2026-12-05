# dsh-lab-plugin

DSH 个人插件：首次加载时把 `cloud-ci-runner` 技能写入 `$DSH_HOME/skills/`，新会话自动可用。

## 安装

在 DSHM 端侧执行：

```
pnpm add github.com/xikaishang827-web/dsh-lab-plugin
```

或在 设置 → 插件 → 安装插件 填入同一地址。安装后需重启 DSHM 生效。

## 内容

- `skills/cloud-ci-runner.md`：云端 CI + PC runner + 试验库（labs）+ promote + 外部仓库测试的完整规范。

## 说明

插件只做一件事：若技能文件不存在则复制过去；已存在则不动，不会覆盖你的修改。异常被吞掉，绝不阻塞启动。
