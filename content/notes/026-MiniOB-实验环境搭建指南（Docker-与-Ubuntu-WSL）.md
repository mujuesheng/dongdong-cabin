---
id: 26
title: "MiniOB 实验环境搭建指南（Docker 与 Ubuntu/WSL）"
summary: "详解 MiniOB 数据库内核开发环境的三种搭建方式（导入 Docker 镜像、自建镜像、本机 Ubuntu/WSL 安装）与常见避坑要点。"
category: "计算机核心课"
tags: ["数据库", "MiniOB", "Docker", "环境搭建"]
is_pinned: false
created_at: "2026-12-11 02:25:36"
updated_at: "2026-12-11 02:25:36"
---

# MiniOB 三种环境安装方式

本文档面向第一次使用 MiniOB 的同学。三种方式任选一种即可，不需要全部执行。

推荐顺序：

1. 方式一：导入课程提供的 Docker 镜像，最省事。
2. 方式二：根据 `Dockerfile` 自己构建 Docker 镜像，适合想了解镜像怎么来的同学。
3. 方式三：根据 `apt-packages.txt` 直接安装到本机 Ubuntu/WSL，适合不想使用 Docker 的同学。

本文档默认在 Ubuntu/WSL 终端中操作。Windows 用户建议使用 WSL2 + Ubuntu，不建议在 Windows PowerShell 或 CMD 中直接编译 MiniOB。

## 一、开始前先检查环境

打开 Ubuntu/WSL 终端，执行：

```bash
pwd
```

如果输出类似：

```text
/home/你的用户名
```

说明当前在 Linux/WSL 环境中。

再查看 Ubuntu 版本：

```bash
cat /etc/os-release
```

建议使用：

- Ubuntu 22.04
- Ubuntu 24.04

本文档验证环境为：

```text
Ubuntu 24.04.4 LTS
```

如果使用 Docker，还需要确认 Docker 可用：

```bash
docker --version
docker ps
```

只要 `docker ps` 不报错，说明 Docker 服务可用。

## 二、准备工作目录和 MiniOB 源码

三种方式都建议先把文件放在 Linux 用户目录下：

```bash
mkdir -p ~/MiniOB
cd ~/MiniOB
```

拉取 MiniOB 源码：

```bash
git clone https://github.com/oceanbase/miniob.git miniob
```

如果已经有 `miniob` 目录，不需要重复 clone，可以检查：

```bash
cd ~/MiniOB/miniob
git status
```

拉取 MiniOB 子模块：

```bash
cd ~/MiniOB
git -C miniob submodule update --init
```

说明：后续命令都默认 `miniob` 源码目录位于 `~/MiniOB/miniob`。

## 三、方式一：导入课程 Docker 镜像

适合：想最快进入统一开发环境的同学。

你需要拿到：

```text
miniob-course.tar.gz
MiniOB三种环境安装方式.md
```

把 `miniob-course.tar.gz` 放到 `~/MiniOB` 目录下，然后执行：

```bash
cd ~/MiniOB
docker load -i miniob-course.tar.gz
```

说明：`miniob-course.tar.gz` 是压缩后的 Docker 镜像包。不要执行 `tar -xf miniob-course.tar.gz`，也不要把里面的文件手动解开。Docker 可以直接读取 `.tar.gz`。

如果你的 Docker 版本不能直接读取 `.tar.gz`，再执行：

```bash
cd ~/MiniOB
gunzip -k miniob-course.tar.gz
docker load -i miniob-course.tar
```

解压后应该得到一个文件：

```text
miniob-course.tar
```

注意：`miniob-course.tar` 仍然是 Docker 镜像包，不是普通项目压缩包，不要继续解压它。

检查镜像是否导入成功：

```bash
docker images
```

正常情况下能看到：

```text
miniob-course   latest
```

启动容器：

```bash
cd ~/MiniOB
docker run --rm -it \
  --privileged \
  --name miniob-course \
  -p 6789:6789 \
  -v "$PWD/miniob:/workspace/miniob" \
  miniob-course:latest
```

进入容器后，默认工作目录是：

```text
/workspace/miniob
```

编译 MiniOB：

```bash
bash build.sh debug --make -j"$(nproc)"
```

运行 MiniOB：

```bash
cd build_debug
./bin/observer -f ../etc/observer.ini -P cli
```

看到 `miniob >` 后输入：

```sql
CREATE TABLE t1(id int, name char);
INSERT INTO t1 VALUES (1, 'a');
SELECT * FROM t1;
EXIT;
```

能看到 `SUCCESS` 和查询结果，说明环境正常。

## 四、方式二：根据 Dockerfile 自己构建镜像

适合：想自己构建 Docker 镜像，或没有拿到 `miniob-course.tar.gz` 的同学。

你需要拿到整个 `course_env` 目录，至少包含：

```text
course_env/Dockerfile
course_env/apt-packages.txt
course_env/start_mysql_for_miniob_test.sh
```

目录结构应类似：

```text
~/MiniOB
├── course_env
│   ├── Dockerfile
│   ├── apt-packages.txt
│   └── start_mysql_for_miniob_test.sh
└── miniob
    ├── build.sh
    ├── CMakeLists.txt
    └── src
```

构建镜像：

```bash
cd ~/MiniOB
git -C miniob submodule update --init
docker build -t miniob-course:latest -f course_env/Dockerfile .
```

构建完成后检查：

```bash
docker images miniob-course
```

启动容器：

```bash
cd ~/MiniOB
docker run --rm -it \
  --privileged \
  --name miniob-course \
  -p 6789:6789 \
  -v "$PWD/miniob:/workspace/miniob" \
  miniob-course:latest
```

进入容器后编译运行：

```bash
bash build.sh debug --make -j"$(nproc)"
cd build_debug
./bin/observer -f ../etc/observer.ini -P cli
```

## 五、方式三：根据 apt-packages.txt 安装到本机 Ubuntu/WSL

适合：不想使用 Docker，想直接在自己的 Ubuntu/WSL 中编译 MiniOB 的同学。

你需要拿到：

```text
course_env/apt-packages.txt
```

安装系统依赖：

```bash
cd ~/MiniOB
sudo apt-get update
sudo xargs -a course_env/apt-packages.txt apt-get install -y
```

初始化 MiniOB 第三方依赖：

```bash
cd ~/MiniOB/miniob
bash build.sh init
```

编译 MiniOB：

```bash
bash build.sh debug --make -j"$(nproc)"
```

运行 MiniOB：

```bash
cd build_debug
./bin/observer -f ../etc/observer.ini -P cli
```

输入测试 SQL：

```sql
CREATE TABLE t1(id int, name char);
INSERT INTO t1 VALUES (1, 'a');
SELECT * FROM t1;
EXIT;
```

能看到 `SUCCESS` 和查询结果，说明本机环境配置成功。

## 六、可选：运行更多测试

### 1. 基础 SQL 验证

进入容器或本机 MiniOB 目录后执行：

```bash
cd ~/MiniOB/miniob
bash build.sh debug --make -j"$(nproc)"
cd build_debug
./bin/observer -f ../etc/observer.ini -P cli
```

输入：

```sql
CREATE TABLE env_check(id int, age int, name char, score float);
INSERT INTO env_check VALUES (1, 18, 'alice', 90.5);
INSERT INTO env_check VALUES (2, 20, 'bob', 88.0);
SELECT * FROM env_check;
CREATE INDEX idx_env_check_id ON env_check(id);
SELECT * FROM env_check WHERE id=1;
DELETE FROM env_check WHERE id=2;
SELECT * FROM env_check;
EXIT;
```

### 2. GTest 单元测试

```bash
cd ~/MiniOB/miniob/build_debug
ctest --timeout 60 --output-on-failure -E "bplus_tree_log_test|bplus_tree_test|disk_log_handler_test|mvcc_trx_log_test"
```

说明：MiniOB 原始仓库中有少数单测本身耗时较长或会失败，不能简单理解为环境坏了。上面的命令排除了已知不稳定项，用于快速检查测试框架是否可用。

### 3. 官方集成测试

如果使用 Docker 容器，先启动 MySQL：

```bash
start_mysql_for_miniob_test
```

然后执行：

```bash
cd /workspace/miniob/test/integration_test
python3 libminiob_test.py -c conf.ini
```

说明：官方集成测试会对比 MiniOB 和 MySQL 的结果。原始 MiniOB 中部分功能未完整实现，所以某些测试失败不一定是环境问题。

## 七、常见问题

### 1. docker: command not found

说明 Docker 没有安装。Windows + WSL 用户建议安装 Docker Desktop，并开启 WSL 集成。

### 2. Cannot connect to the Docker daemon

说明 Docker 服务没有启动。Windows + WSL 用户先打开 Docker Desktop，等待启动完成，再回到 Ubuntu 终端执行：

```bash
docker ps
```

### 3. docker load 找不到 miniob-course.tar.gz

先确认当前目录：

```bash
pwd
ls
```

如果 `miniob-course.tar.gz` 不在当前目录，需要进入该文件所在目录，或写完整路径：

```bash
docker load -i /path/to/miniob-course.tar.gz
```

如果你拿到的是未压缩版本，也可以使用：

```bash
docker load -i /path/to/miniob-course.tar
```

### 4. 进入容器后找不到 build.sh

说明源码挂载路径不对。退出容器：

```bash
exit
```

确认本机源码目录：

```bash
cd ~/MiniOB
ls miniob
```

应该能看到：

```text
build.sh
CMakeLists.txt
src
```

然后重新执行 `docker run` 命令。

### 5. 不建议放在 /mnt/c 目录编译

WSL 中 `/mnt/c/...` 是 Windows 磁盘路径，编译大量 C++ 文件时容易慢，也可能遇到权限或换行问题。建议统一放在：

```text
~/MiniOB
```
