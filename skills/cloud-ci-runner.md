---
name: cloud-ci-runner
description: GitHub Actions 云端构建 + Windows PC 自托管 runner 的整套方案（dsh-cloud-lab）。平板无法执行编译/浏览器/数据库/长任务时，用云端 runner 或 PC runner 代跑；含仓库、token、工作流、runner 自动启动、Pages 预览与全部踩坑点。
whenToUse: 需要跑测试/构建/浏览器/数据库/长任务、要给新仓库接 CI、要恢复或排查 dsh-cloud-lab、要装/修 PC 自托管 runner、要发布网页预览时。
---

# 云端 CI + PC 自托管 runner

## 拓扑（不需要同网络）

```
平板（HarmonyOS） ──HTTPS──► GitHub 仓库/Actions/Pages ◄──HTTPS── PC（Windows）runner
```
PC 只做出站连接，平板只访问 GitHub；**两者不必在同一局域网**。只有旧的“SSH 直连 PC”方案才要求同网，已废弃。

## 固定事实（本机）

| 项 | 值 |
|---|---|
| 仓库 | `xikaishang827-web/dsh-cloud-lab`（公开） |
| Pages | https://xikaishang827-web.github.io/dsh-cloud-lab/ |
| token 文件 | `~/gh_token`（600，敏感；缺失或过期则重新生成） |
| PC runner | `LAPTOP-AGPTC0BM`，`C:\actions-runner`，标签 `self-hosted, Windows, X64` |
| PC Git | `C:\tools\MinGit`（用户 PATH） |
| PC Python | `C:\Users\sxk\AppData\Local\Programs\Python\Python312` |
| runner 自启 | 计划任务 `GitHubActionsRunner` → `wscript C:\actions-runner\run-hidden.vbs` |
| 平板 Python 包 | 74 个，见《Python包清单.md》 |

## 工作流

| 文件 | 触发 | 作用 |
|---|---|---|
| `ci.yml` | push/手动 | ruff + pytest（3.11/3.12 矩阵）+ junit artifact |
| `preview.yml` | push/手动 | `scripts/build_site.py` 构建 `docs/index.md` → 部署 Pages |
| `compute.yml` | 手动 | 云端执行指定脚本，把 `results/` 提交回仓库 |
| `e2e.yml` | push/手动 | Playwright 打开构建产物做端到端断言 |
| `pg.yml` | push/手动 | Postgres 16 service + `tests/test_pg.py` |
| `runner-smoke.yml` / `runner-checkout.yml` | 手动 | 自托管 runner 体检 |
| `pc-setup.yml` / `pc-python.yml` | 手动 | 给 PC 装 MinGit / Python 3.12 |
| `env-check.yml` / `python-check.yml` | 手动 | 环境诊断 |

## 常用操作（用 python 工具 + requests 调 API）

```python
tok = open('/data/storage/el2/base/haps/entry/files/gh_token').read().strip()
H = {'Authorization': 'Bearer ' + tok, 'Accept': 'application/vnd.github+json',
     'X-GitHub-Api-Version': '2022-11-28'}
api = 'https://api.github.com/repos/xikaishang827-web/dsh-cloud-lab'
```

- 触发：`POST {api}/actions/workflows/<file>/dispatches` body `{"ref":"main"}`（带 inputs 时加 `inputs`）
- 查运行：`GET {api}/actions/runs?per_page=5`；日志：`GET /actions/runs/{id}/logs`（zip）
- 下载 artifact：`GET /actions/runs/{id}/artifacts` → `archive_download_url`
- 改文件：`PUT /contents/<path>`（带 sha）；删文件：`DELETE /contents/<path>`
- 建仓库：`POST /user/repos`；改公开：`PATCH {api}` body `{"private": false}`

## PC runner 关键坑

1. runner 包（2.338.2）**没有 `svc.cmd`**；`bin\RunnerService.exe` 只认 `init`，不能 `install`。
2. 自动启动用「计划任务 + 隐藏 VBS」：
   ```powershell
   Set-Content 'C:\actions-runner\run-hidden.vbs' -Encoding ASCII `
     -Value 'CreateObject("WScript.Shell").Run "C:\actions-runner\run.cmd", 0, False'
   schtasks /create /tn "GitHubActionsRunner" /tr "wscript.exe C:\actions-runner\run-hidden.vbs" /sc onlogon /rl limited /f
   ```
   用 PowerShell `>` 写 VBS 会变 UTF-16 → VBScript 800A0400，必须 `-Encoding ASCII`。
3. runner 进程的 PATH 是启动时的快照：装了 Git/Python 后要重启 runner 才生效；临时可在工作流首步 `echo <dir>>>%GITHUB_PATH%`。
4. 重启后立刻跑 checkout 可能遇到 `Connection was reset`（网络未就绪），**重试一次**即可。

## 仓库侧坑

- `workflow` 权限缺失 → 推 `.github/workflows/*` 被拒；需 fine-grained 的 Workflows RW + Actions RW。
- git 认证用 `https://oauth2:<token>@github.com/...`（`x-access-token:` 会退化要求用户名）。
- 私有仓库免费版 **没有 Pages**（需 Pro 或转公开）。
- `.gitignore` 忽略 `results/` 会让 compute 的结果提交不上去。
- ruff 默认规则会挑 import 顺序（`I001`），stdlib 与第三方分组空行 → 否则 ci 失败。

## 换一个仓库怎么做

1. 建新仓库（免费 Pages 需公开）；
2. token：细粒度需把新仓库加入可访问列表，或改用 classic `repo`+`workflow`；
3. 复制 `.github/workflows/`、`scripts/`、`pyproject.toml`、`requirements*.txt`；
4. Pages：Settings → Pages → Source = GitHub Actions；
5. **runner 是按仓库注册的**：新仓库需重新注册（另建 `C:\actions-runner-<repo>`，或组成 org 级 runner 一次覆盖多仓库）；
6. 把上面「固定事实」与 `api` 地址改成新仓库。

## 验证顺序

1. `GET /actions/runners` → online；
2. 跑 `runner-checkout.yml` → 成功说明 git/python 正常；
3. push 一次 → ci/preview/e2e/pg 全绿；
4. 打开 Pages 地址确认 200。

## 试验库模式（labs/）

约定：所有待验证代码先放本仓库 `labs/<项目名>/`，验证通过后再提升到目标仓库。

- 触发：`POST /actions/workflows/sandbox.yml/dispatches`，
  inputs `{"path": "labs/<项目名>", "command": "pytest -q"}`（命令可任意，如 `python scripts/run.py`）。
- 通过标准：run 结论 success。
- 提升方式：
  1. 手动：用 Contents API 把 `labs/<项目名>/**` 写进目标仓库的分支，再开 PR；
  2. 自动：加 `promote.yml`（workflow_dispatch: source/target_repo/target_branch），
     用 `secrets.PROMOTE_TOKEN`（需目标仓库 Contents 写权限）推送到目标仓库的 `lab-*` 分支。
- **安全**：本仓库是公开的，`labs/` 里不要放私有代码、密钥、客户数据；
  私有项目请另建一个**私有** lab 仓库（Pages 仍用公开那个）。
- token：细粒度 token 需把目标仓库加入可访问列表，或换 classic `repo`+`workflow`。

## 自动化：sandbox 一键「测试 → 提升」

`sandbox.yml` 输入：`path`、`command`、`runner`(auto/pc/cloud)、`target_repo`、`target_branch`。

- `pick` job：`auto` 时用 `LAB_TOKEN` 查 runner 是否在线 → PC 优先，否则云端；
- `test_pc`（self-hosted Windows）与 `test_cloud`（ubuntu）二选一执行；
- `promote` job：测试成功且填了 `target_repo` 时，把 `path` 目录推到目标仓库的
  `target_branch`（默认 `lab-<目录名>`），不直接写 main。

**唯一需要手动配置**：仓库 Settings → Secrets and variables → Actions 添加
`LAB_TOKEN`（PAT，需目标仓库 Contents 读写 + Actions 读 + Metadata 读）。

## 试验执行优先级（固定策略）

1. **PC 本地**（self-hosted runner，在线时）—— 最接近本机环境
2. **云端 runner**（PC 离线或需要 Linux/浏览器/DB 时）
3. **平板本地**（python 工具）—— 仅做秒级冒烟/语法检查/预览，不承担正式测试

平板本地只用于快速验证；正式结论以 PC/云端 run 的 success 为准。

### promote 的行为与注意

- 当前实现把 `labs/<项目>` 目录作为**分支根**强制推送（`git push -f`），目标分支原有文件会被替换；
- 目标分支建议用 `lab-*`，通过 PR 合并到 main，不要直接推 main；
- 若目标仓库希望保留原有结构，可在 promote 里改成推送到子目录（先 clone 目标分支再复制）而不是 force push。

## 外部仓库（如 violin-game）怎么进试验

**本仓库不会自动监听其他仓库**；`labs/` 只测本仓内容，sandbox 也不会去拉别的仓库。
所以别的仓库改了代码、如果没人显式送进 lab，就不会有试验记录。两种正确姿势：

1. **复制进 lab**：把目标仓库代码放到 `labs/<项目>/`，用 `sandbox` 跑，通过后 promote 回目标仓库；
2. **直接测外部仓库**：`test-external.yml`（inputs: `repo`、`ref`、`command`、`runner`）——
   用 `LAB_TOKEN` checkout 目标仓库并执行命令，不复制、不污染 lab。
   例：`repo=xikaishang827-web/violin-game, command="node --version"`。

注意：目标仓库自身若有 CI（如 violin-game 的 `verify.yml`），那是它自己的流水线，
不代表走过 lab；「先 lab 后目标仓」必须显式用上面两种方式之一。
