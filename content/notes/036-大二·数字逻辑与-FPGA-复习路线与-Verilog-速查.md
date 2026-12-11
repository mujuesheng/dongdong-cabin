---
id: 36
title: "大二·数字逻辑与 FPGA 复习路线与 Verilog 速查"
summary: "系统梳理数字逻辑与 Verilog HDL 期末六大考点、四种触发器特征方程对比表、Mealy/Moore 状态机分析流程及经典三段式 FSM Verilog 代码模板。"
category: "大二·数字逻辑与FPGA"
tags: ["大二", "数字逻辑", "Verilog", "FPGA", "期末复习"]
is_pinned: false
created_at: "2026-12-11 07:17:35"
updated_at: "2026-12-11 07:17:35"
---

# 大二·数字逻辑与 FPGA 复习路线与 Verilog 速查

本分类已归档**数字逻辑第 2–6 章核心课件**、**172 页 Verilog HDL 入门教程**、**Vivado & Basys3 实验指导书**及**期末复习提纲与真题解析**，覆盖课堂理论与 FPGA 上板全流程。

## 一、期末复习主线与必考题型

1. **数制与编码（第 2 章）**：二/八/十/十六进制互转、原码/反码/补码表示范围（$n$ 位补码为 $[-2^{n-1}, 2^{n-1}-1]$）、补码加减法双符号位（变形补码）判溢出、8421 BCD 码与格雷码转换。
2. **逻辑代数与化简（第 3 章）**：德摩根律、反演规则与对偶规则、最小项/最大项展开、**3–5 变量卡诺图（含无关项 $\times$）化简**，以及将结果统一变换为纯“与非”或纯“或非”门实现。
3. **组合逻辑电路（第 4 章）**：
   - 分析四步法：写表达式 $\rightarrow$ 化简 $\rightarrow$ 列真值表 $\rightarrow$ 归纳功能。
   - 必考中规模器件应用：利用 **3-8 译码器（74LS138）** 和 **数据选择器（MUX，如 8 选 1 / 4 选 1）** 实现任意逻辑函数。
   - **竞争-冒险**：判断是否存在 $A+\bar{A}$ 或 $A\cdot\bar{A}$ 消去项，通过**增加冗余项**（卡诺图相切圈补圈）消除静态冒险。
4. **触发器与时序逻辑（第 5–6 章 · 压轴大题）**：写出驱动方程、状态方程与输出方程，绘制状态转换表、状态图与时序波形，并判断电路是否**能自启动**。

## 二、四种常用触发器特征方程速查表

| 触发器 | 特征方程 $Q^{n+1}$ | 约束条件 | 典型逻辑功能 |
| :--- | :--- | :---: | :--- |
| **SR 触发器** | $Q^{n+1} = S + \bar{R}Q^n$ | $SR = 0$ | 置 1 / 置 0 / 保持（$S=R=1$ 禁用） |
| **D 触发器** | $Q^{n+1} = D$ | 无 | 延迟锁存，同步数字电路最常用寄存器单元 |
| **JK 触发器** | $Q^{n+1} = J\bar{Q}^n + \bar{K}Q^n$ | 无 | 集保持($00$)、置0($01$)、置1($10$)、翻转($11$)于一身 |
| **T 触发器** | $Q^{n+1} = T\bar{Q}^n + \bar{T}Q^n = T \oplus Q^n$ | 无 | $T=1$ 翻转（二分频计数器核心），$T=0$ 保持 |

## 三、Verilog HDL 编码规范与三段式 FSM 模板

### 核心避坑铁律
- **组合逻辑**（`always @(*)`）使用**阻塞赋值 `=`**，所有 `if / case` 分支必须写全（配 `else / default`），避免综合出意外锁存器（Latch）。
- **时序逻辑**（`always @(posedge clk)`）统一使用**非阻塞赋值 `<=`**，禁止在同一 `always` 块混用阻塞与非阻塞赋值。
- **Moore 型状态机**输出仅取决于当前状态；**Mealy 型状态机**输出同时取决于当前状态与当前输入。

### 经典三段式 Moore 状态机模板（检测序列 `101`）

```verilog
module seq_detect_101 (
    input  wire clk,
    input  wire rst_n,
    input  wire din,
    output reg  dout
);
    localparam S0 = 2'b00, S1 = 2'b01, S2 = 2'b10, S3 = 2'b11;
    reg [1:0] curr_state, next_state;

    // 第一段：时序逻辑描述状态转移
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n)
            curr_state <= S0;
        else
            curr_state <= next_state;
    end

    // 第二段：组合逻辑判断次态条件
    always @(*) begin
        case (curr_state)
            S0: next_state = din ? S1 : S0;
            S1: next_state = din ? S1 : S2;
            S2: next_state = din ? S3 : S0;
            S3: next_state = din ? S1 : S2;
            default: next_state = S0;
        endcase
    end

    // 第三段：同步寄存输出（无毛刺）
    always @(posedge clk or negedge rst_n) begin
        if (!rst_n)
            dout <= 1'b0;
        else
            dout <= (next_state == S3);
    end
endmodule
```

> 实验上板建议：先对照书架中的《Vivado FPGA 设计流程指导》完成仿真波形验证，再结合《FPGA Basys3 开发实验指导书》核对 XDC 管脚约束后烧录。
