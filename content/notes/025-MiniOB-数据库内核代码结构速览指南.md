---
id: 25
title: "MiniOB 数据库内核代码结构速览指南"
summary: "快速梳理教学数据库内核 MiniOB 的目录结构、CMake 编译流程、SQL 解析执行链路与存储管理核心源码入口。"
category: "计算机核心课"
tags: ["数据库内核", "MiniOB", "C++"]
is_pinned: false
created_at: "2026-12-11 02:25:36"
updated_at: "2026-12-11 02:25:36"
---

# MiniOB 代码结构简要说明

本文档用于帮助同学第一次打开 MiniOB 项目时快速了解目录结构。MiniOB 是一个教学用数据库系统，代码量相对完整数据库更小，但仍包含数据库服务端、SQL 解析执行、存储管理、测试等模块。

## 一、项目顶层目录

MiniOB 源码拉取后，常见目录如下：

```text
miniob/
├── build.sh              # 编译和初始化脚本
├── CMakeLists.txt        # CMake 总构建入口
├── README.md             # MiniOB 官方项目说明
├── etc/                  # 配置文件
├── src/                  # 核心源码
├── unittest/             # 单元测试
├── test/                 # 功能测试和集成测试
├── deps/                 # 第三方依赖源码
├── docs/                 # 官方文档
├── docker/               # MiniOB 官方 Docker 配置
├── benchmark/            # 性能测试
└── tools/                # 辅助工具
```

初学时最需要关注的是：

- `build.sh`
- `etc/observer.ini`
- `src/`
- `unittest/`
- `test/`

## 二、编译相关文件

### 1. build.sh

`build.sh` 是 MiniOB 最常用的编译脚本。

常用命令：

```bash
bash build.sh init
bash build.sh debug --make -j"$(nproc)"
```

其中：

- `build.sh init`：初始化和安装 MiniOB 需要的第三方依赖。
- `build.sh debug --make`：编译 Debug 版本，适合调试。
- 编译结果默认生成在 `build_debug/` 目录。

### 2. CMakeLists.txt

`CMakeLists.txt` 是 CMake 构建系统的入口。一般同学不需要修改它，除非新增源码文件后需要让 CMake 参与编译。

## 三、配置文件目录 etc

```text
etc/
└── observer.ini
```

`observer.ini` 是 MiniOB 服务端 `observer` 的配置文件。运行 MiniOB 时通常会指定它：

```bash
./bin/observer -f ../etc/observer.ini -P cli
```

初学阶段一般不需要修改配置文件，知道运行时会用到它即可。

## 四、核心源码目录 src

`src/` 是 MiniOB 的核心代码目录，主要包含：

```text
src/
├── observer/     # MiniOB 服务端核心代码
├── obclient/     # MiniOB 客户端代码
├── common/       # 通用基础库
├── oblsm/        # LSM 存储引擎相关代码
├── memtracer/    # 内存追踪工具
└── cpplings/     # C++ 练习/示例代码
```

其中最重要的是 `src/observer/`。

## 五、服务端核心目录 src/observer

`observer` 可以理解为 MiniOB 的数据库服务端。运行时启动的主要程序就是：

```text
build_debug/bin/observer
```

源码入口在：

```text
src/observer/main.cpp
```

`src/observer/` 下常见模块如下：

```text
src/observer/
├── main.cpp       # 服务端入口
├── net/           # 网络通信和客户端连接处理
├── session/       # 会话管理
├── event/         # SQL 请求事件封装
├── sql/           # SQL 解析、语句、执行计划和执行器
├── storage/       # 存储、表、记录、索引、事务、日志等
├── catalog/       # 元数据/目录信息
└── common/        # observer 内部通用类型和初始化逻辑
```

可以粗略理解为：

```text
客户端输入 SQL
  -> net 接收请求
  -> session/event 封装请求
  -> sql 解析并执行 SQL
  -> storage 读写表、记录、索引和日志
  -> 返回执行结果
```

## 六、SQL 相关目录 src/observer/sql

`src/observer/sql/` 与 SQL 处理流程有关：

```text
src/observer/sql/
├── parser/      # SQL 词法/语法解析
├── stmt/        # SQL 语句对象，例如 select、insert、create table
├── expr/        # 表达式和值计算
├── optimizer/   # 查询优化相关逻辑
├── operator/    # 逻辑/物理算子
├── executor/    # SQL 执行入口
├── plan_cache/  # 执行计划缓存
└── query_cache/ # 查询缓存
```

简单理解：

- `parser/`：把用户输入的 SQL 字符串解析出来。
- `stmt/`：把 SQL 转成 MiniOB 内部的语句对象。
- `operator/`：表示执行时使用的算子，例如扫描表、投影、连接等。
- `executor/`：真正驱动 SQL 执行并返回结果。

如果后续实验涉及 SQL 功能，通常会接触这里。

## 七、存储相关目录 src/observer/storage

`src/observer/storage/` 负责数据落盘、记录管理、索引、事务等：

```text
src/observer/storage/
├── db/       # 数据库对象管理
├── table/    # 表对象和表元数据
├── record/   # 记录管理
├── index/    # 索引，主要包括 B+Tree
├── buffer/   # Buffer Pool 缓冲池
├── field/    # 字段信息
├── trx/      # 事务相关逻辑
├── clog/     # 日志相关逻辑
├── common/   # 存储层通用结构
├── default/  # 默认存储处理器
└── persist/  # 持久化辅助逻辑
```

简单理解：

- `table/`：管理一张表。
- `record/`：管理表中的一条条记录。
- `index/`：管理索引结构。
- `buffer/`：管理磁盘页在内存中的缓存。
- `trx/`：管理事务。
- `clog/`：管理日志。

如果后续实验涉及存储、索引、事务等功能，通常会接触这里。

## 八、客户端目录 src/obclient

`src/obclient/` 是 MiniOB 客户端代码，编译后生成：

```text
build_debug/bin/obclient
```

初学阶段可以优先使用 `observer -P cli` 直接进入交互模式，不一定要单独使用 `obclient`。

## 九、测试目录

### 1. unittest

`unittest/` 是单元测试目录：

```text
unittest/
├── common/
├── oblsm/
└── observer/
```

编译后可以在 `build_debug/` 下运行：

```bash
ctest --output-on-failure
```

也可以单独运行某个测试程序，例如：

```bash
cd build_debug
./unittest/record_manager_test
```

### 2. test

`test/` 是功能测试和集成测试目录：

```text
test/
├── case/              # 老版功能测试
├── integration_test/  # 新版集成测试
└── sysbench/          # sysbench 相关脚本
```

其中 `test/integration_test` 会同时运行 MiniOB 和 MySQL，对比 SQL 执行结果。

## 十、编译产物目录 build_debug

执行：

```bash
bash build.sh debug --make -j"$(nproc)"
```

后会生成：

```text
build_debug/
├── bin/
│   ├── observer   # MiniOB 服务端
│   └── obclient   # MiniOB 客户端
├── lib/           # 编译生成的库文件
└── unittest/      # 单元测试可执行文件
```

常用运行命令：

```bash
cd build_debug
./bin/observer -f ../etc/observer.ini -P cli
```

## 十一、初学建议

第一次接触 MiniOB 时，不建议一开始就试图读完整个工程。建议按下面顺序了解：

1. 先会编译和运行：`build.sh`、`build_debug/bin/observer`。
2. 再知道服务端入口：`src/observer/main.cpp`。
3. 再看 SQL 处理：`src/observer/sql/`。
4. 再看数据存储：`src/observer/storage/`。
5. 最后结合实验任务和测试用例定位具体文件。

对于本次环境搭建实验，同学只需要知道 MiniOB 的大致目录结构、如何编译运行、测试文件在哪里即可，不要求深入理解数据库内部实现。
