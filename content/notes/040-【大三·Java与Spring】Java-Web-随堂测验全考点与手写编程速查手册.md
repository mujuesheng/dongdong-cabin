---
id: 40
title: "【大三·Java与Spring】Java Web 随堂测验全考点与手写编程速查手册"
summary: "Java 企业级 Web 应用开发全 PPT 考点与手写编程速查手册，覆盖 Servlet/JSP、JDBC、Spring IoC/AOP、Spring MVC、MyBatis、过滤器/拦截器与高频手写代码模板。"
category: "大三·Java与Spring"
tags: ["大三", "Java", "Java Web", "Spring", "随堂测验", "考试速查"]
is_pinned: true
created_at: "2026-12-11 17:14:30"
updated_at: "2026-12-11 17:14:30"
---

> 📎 **本速查手册同时提供完整交互式 HTML 与高清 PDF 附件下载**，在线阅读版可直接配合右侧目录速查考点与手写代码模板。

#### 📝 简答题范围（极细概念，照原话抄！）

1. Servlet 与 Java Web 经典模式 （Web1 + Web2）：MVC、JSP、9大内置对象、Servlet 生命周期/执行过程、注解与 web.xml 调用、Filter 过滤器、JavaBean、Tomcat 与 WAR 发布。

2. Spring 与 Spring MVC （Web3 + Web4）：3大痛点、体系结构、IoC/DI/AOP、Bean 创建与 6 种作用域、@Autowired/@Resource/@Qualifier、Spring MVC 6步流程与5大组件、参数接收、返回值、表单数据绑定、拦截器 vs 过滤器。

#### 💻 编程题范围（手写生活应用题，照模板改！）

1. JDBC 编程题 （Web1 第5节）：标准5步曲（加载驱动→建立连接→PreparedStatement执行SQL→处理ResultSet→关闭连接），增删改查(CRUD) + 事务转账完整手写模板与生活应用范例。

2. Spring Boot 编程题 （Web7）：数据库访问可三选一（ 推荐零基础首选 JPA ，代码最少；备选 MyBatis 注解版/XML版 或 JDBC ），配齐 Entity + Repository/Mapper + Service + RestController 全套零基础逐行注释范例。

### ⚡ 55分钟考场救命攻略（完全零基础也能稳拿高分）

- 第一步（0~2分钟）翻目录/索引定位： 简答题问“请说出什么是XXX”“简述XXX过程/区别”，立刻翻书尾 【中文/英文关键词总索引】 或书首 【精确页码目录】 ，3秒锁定页码，直接把 [定义原话] 和 [高频简答答题库] 抄到试卷上，分点作答（①②③）！
- 第二步（2~20分钟）秒杀所有简答题： 简答题每题抓关键词，不要漏点（例如问 Filter 必须写 init/doFilter/destroy ；问 Bean 作用域写全 6 种并标明默认 singleton ；问 Spring MVC 流程写全 6 步和 5 大核心组件）。
- 第三步（20~35分钟）手写 JDBC 编程题： 翻到 第四部分 JDBC 万能手写模板 ，看清题目给的 表名、字段名、操作要求（增/删/改/查） ，只需替换 5 处：①类名 ②SQL语句 ③问号参数类型与序号（ 从1开始！ ） ④ rs.getXxx("列名") ⑤返回类型。代码框架一个字母都不用自己编！
- 第四步（35~55分钟）手写 Spring Boot 编程题： 强烈推荐直接套 第五部分 · 方案一（Spring Data JPA） ！只需写 4 个短文件：① Entity 实体类（加 @Entity @Data @Id ）② Repository 接口（继承 JpaRepository ，甚至不用写SQL！）③ Service （注入 Repository 调方法）④ RestController （写 @GetMapping/@PostMapping/@PutMapping/@DeleteMapping ）。若题目要求自定义复杂 SQL，可加 @Query 或直接套 方案二 MyBatis 注解版 （ @Select/@Insert/@Update/@Delete ）。

| 手册模块 | 对应原课件 | 考试题型 | 本模块核心救命武器 |
| --- | --- | --- | --- |
| 第一部分 C++转Java速通急救 | 零基础/C++前置 | 编程题基础 | C++↔Java 12条无缝对照表 、SQL↔Java类型、三层架构图 |
| 第二部分 Servlet 与 Java Web | Web1 + Web2 | 简答题 | 逐页无遗漏知识点 + 10道高频综合简答标准答案库 |
| 第三部分 Spring 与 Spring MVC | Web3 + Web4 + 教材 | 简答题 | 含原图全表 + AOP7术语/Bean生命周期/事务隔离 + 11题标准库 |
| 第四部分 JDBC 编程全攻略 | Web1 第5节 | 编程题 | CRUD+事务万能模板（逐行注释）+ 图书管理 & 校园一卡通双实战 |
| 第五部分 Spring Boot 全家桶 | 入门/核心/Web7/JWT | 编程+简答 | 6特性/自动配置5环节/配置读取3方式/日志 + JPA/MyBatis/JDBC + REST/Redis/JWT |
| 第六部分 微服务与 Spring Cloud | 新增微服务PPT | 简答/拓展 | 单体vs微服务、技术栈表、Nacos/LoadBalancer/Gateway/OpenFeign/Sentinel |
| 第七部分 72条名词解释大典 | 全范围极细概念 | 简答秒抄 | 专攻“请说出什么是XXX”超细题，72条原话定义一秒直抄 |
| 第八部分 全书双索引 | 全范围速查 | 全场通用 | 英文/注解/类名 A-Z 索引 + 中文知识点索引（精确页码） |

## 完整目录（带精确页码 · 考场 3 秒定位）

说明：所有页码与本手册底部“第 X 页”严格一致。简答题翻第二、三、六、七部分；编程题翻第一、四、五部分；任意名词/注解直翻末尾【第八部分 · 双索引】。

## 第一部分：C++ 程序员 3 分钟转 Java Web 急救包（编程题扫盲前置）

好消息：你会写 C++，就已经掌握了 Java 80% 的语法！ Java 的 if/else 、 for 、 while 、 switch 、运算符、 class 、 try/catch 几乎和 C++ 一模一样。下面这张对照表帮你 3 分钟打通 C++ 到 Java 的所有差异 ，避免手写时把 C++ 习惯带进 Java 试卷扣分！

## 1.1 【专属外挂】C++ ↔ Java 语法 12 条无缝对照表（防手写串台！）

| 语法场景 | 你熟悉的 C++ 写法 | Java 对应写法（考试照抄！） | 手写防扣分红线 |
| --- | --- | --- | --- |
| 1. 引入头文件 | #include <vector> using namespace std; | import java.sql.*; import java.util.*; | 末尾必加分号 ; |
| 2. 定义类 | class Book { public: ... }; | public class Book { ... } | 大括号末尾没有分号！ 每个成员单独写 public/private |
| 3. 指针与对象 | Book* b = new Book(); b->name; delete b; | Book b = new Book(); b.getName(); （自动回收） | 绝对没有 * 、 -> 和 delete ！ 一律用点号 . |
| 4. 字符串比较 | if (s1 == "admin") | if ("admin".equals(s1)) | 字符串判等严禁用 == ！ 必须用 .equals() |
| 5. 动态数组 | vector<Book> v; v.push_back(b); v[0]; | List<Book> list = new ArrayList<>(); list.add(b); list.get(0); | 大小是 list.size() ，遍历直接 for (Book b : list) |
| 6. 键值对字典 | unordered_map<string,int> m; m["a"] = 1; | Map<String, Object> m = new HashMap<>(); m.put("a", 1); m.get("a"); | 不能用 m["a"] ，必须用 put/get |
| 7. 继承与接口 | class B : public A | 继承类： class B extends A 实现接口： class B implements I | 接口( interface )约等于 C++ 的纯虚基类 |
| 8. 常量与空值 | const int N = 10; / nullptr | private static final int N = 10; / null | null 全小写；布尔类型是 boolean （不是 bool ） |
| 9. 基本类型包装 | int / long / double | Integer / Long / Double （可为 null ） | 泛型 List<Integer> 、JPA 实体类必须用包装类 |
| 10. 控制台打印 | cout << "id=" << id << endl; | System.out.println("id=" + id); | 字符串直接用 + 拼接数字 |
| 11. 入口 main | int main() { return 0; } | public static void main(String[] args) | 必须写在某个 class 内部 |
| 12. 自动释放资源 | C++ RAII（出作用域自动析构） | try (Connection conn = ...) { ... } | JDBC 括号里声明连接，出大括号自动 close() ！ |

## 1.2 数据库表字段 ↔ Java 数据类型 黄金对照表

考场拿到生活应用题，题目通常会给出数据库表结构（如商品表、图书表、学生表）。按此表直接把表字段翻译成 Java 实体类属性：

| MySQL 字段类型 | Java 实体类属性类型 | JDBC 取值/设值方法 | 常见生活题字段示例 |
| --- | --- | --- | --- |
| INT | Integer （或 int ） | rs.getInt("列名") / pstmt.setInt(1, val) | age 年龄、 stock 库存、 status 状态 |
| BIGINT | Long （或 long ） | rs.getLong("列名") / pstmt.setLong(1, val) | id 主键编号、 orderId 订单号 |
| VARCHAR / TEXT | String | rs.getString("列名") / pstmt.setString(1, val) | name 姓名/书名、 phone 手机号、 address 地址 |
| DOUBLE / FLOAT | Double / Float | rs.getDouble("列名") / pstmt.setDouble(1, val) | score 成绩、 price 价格、 weight 重量 |
| DECIMAL(10,2) | BigDecimal （或 Double ） | rs.getBigDecimal("列名") / pstmt.setBigDecimal(...) | amount 订单金额、 balance 账户余额 |
| TINYINT(1) / BIT | Boolean | rs.getBoolean("列名") / pstmt.setBoolean(1, val) | isBorrowed 是否借出、 isDeleted 是否删除 |
| DATE / DATETIME | String / LocalDateTime / Date | rs.getString("列名") 或 rs.getTimestamp("列名") | createTime 创建时间（手写考试用 String 最不易写错） |

## 1.3 Spring Boot 标准三层架构全景图（考场写代码顺序）

无论生活应用题让你写“图书借阅”“点餐系统”“二手商品”“医院挂号”还是“成绩管理”， Spring Boot 后端永远只有这 4 个核心角色 ，按下面从实体到控制层依次写，绝对不会乱：

## 1.4 考场审题 4 步拆解法（把生活应用题翻译成代码）

- 第一步：圈出“对象”和“属性” → 写出实体类。 例如题目说“设计一个外卖订单系统，订单包含订单号、菜品名、总价、状态”，立刻定出类名 Order ，字段 id(Long) 、 dishName(String) 、 totalPrice(Double) 、 status(String) 。
- 第二步：圈出“要做什么操作” → 对应 CRUD 和 HTTP 方法。 “新增/添加/下单/注册/发布/借书” → INSERT → @PostMapping + @RequestBody → JPA 用 save() “查询全部/查看列表” → SELECT * → @GetMapping → JPA 用 findAll() “按ID查详情/按名称搜索” → SELECT ... WHERE → @GetMapping("/{id}") + @PathVariable → JPA 用 findById(id) / findByNameContaining(...) “修改/更新/改价格/改状态/还书” → UPDATE → @PutMapping("/{id}") → JPA 用 save() “删除/下架/取消” → DELETE → @DeleteMapping("/{id}") → JPA 用 deleteById(id)
- 第三步：判断考题是纯 JDBC 还是 Spring Boot。 如果题目要求 用 JDBC 编写 ：翻到 第四部分 ，写 1 个实体类 + 1 个 DAO 类（含 Class.forName 、 DriverManager.getConnection 、 PreparedStatement 、 ResultSet ）。 如果题目要求 用 Spring Boot 编写 ：翻到 第五部分 ，直接按“配置 → 实体类 → Repository/Mapper → Service → Controller”五块照抄换名！
- 第四步：手写防扣分细节。 包名( package )和导包( import )尽量写出关键包（如 java.sql.* 、 org.springframework.web.bind.annotation.* 、 javax.persistence.* ）；所有大括号 {} 和分号 ; 成对检查；方法名和类名拼写保持前后一致。

## 第二部分：Servlet 与 Java Web 经典开发模式（简答题核心 · Web1 & Web2 完整教科书版）

本部分 100% 无删减 收录 Web1（Java Web 经典开发模式） 与 Web2（用 Tomcat 构建 Web 站点） 的全部文字定义、表格、流程与 全部完整示例代码（逐行加注） ，完全替代纸质课本！

## 2.1 Java 企业级 Web 应用开发的三种模式与经典 MVC

### 原生 Java Web 经典 MVC 架构（必考简答！）

MVC 是 Model-View-Controller（模型-视图-控制器） 的缩写。在原生 Java Web 中各层职责与优缺点如下（Web1 Slide 4）：

| MVC 层级 | 承担技术 | 核心职责（简答原话） |
| --- | --- | --- |
| Model（模型） | JavaBean | 主要用于 封装业务数据 （改进分层模式下，模型层广义包含 JavaBean 实体、Service 业务层和 DAO 数据访问层）。 |
| View（视图） | JSP | 本质是 动态网页模板 ，负责 数据的渲染和展示 ， 不包含业务逻辑 。 |
| Controller（控制器） | Servlet | 负责 接收 HTTP 请求、解析参数、调用 JavaBean 处理业务 ，并决定将请求转发给哪个 JSP 页面进行响应。 |

- 特点（优点）： 依赖极轻，无需第三方框架，适合初学者理解 HTTP 请求生命周期和 Web 底层原理。
- 缺点： 代码繁多，需要手动处理路由映射、数据库连接池等；随着项目规模扩大， 代码耦合度会急剧升高，维护困难 。
- IDEA 创建方式： 新建项目 → 选择 Maven Archetype → 使用模板 webapp （ maven-archetype-webapp ），可自动生成 Web 目录结构和依赖配置。

## 2.2 JSP（Java Server Pages）技术、JSTL/EL 与 9 大内置对象

- JSP 的 3 类组成元素： ① 指令元素 （ <%@ page ... %> 、 <%@ taglib ... %> ）；② Java 代码段 （脚本片段 <% ... %> 、表达式输出 <%= 变量 %> ）；③ 静态 HTML 代码与标签 。
- JSTL 与 EL（表达式语言）（Web1 Slide 6）： 为了减少 JSP 中 Java 脚本代码的复杂性，Sun 公司制定了一套 标准标签库 JSTL ，同时提供了 EL（Expression Language，表达式语言） （语法 \${属性名} ）。

```
<!-- 【示例1：显示系统时间（指令元素 + HTML + Java代码）】 -->
<%@ page contentType="text/html;charset=UTF-8" language="java" %>
<%@ page import="java.util.Date, java.text.SimpleDateFormat" %>
<html><body>
<%
    Date date = new Date();
    SimpleDateFormat df = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss");
    String today = df.format(date);
%>
当前时间：<%= today %>
</body></html>

<!-- 【示例2：使用 JSTL + EL 标签库遍历学生列表（简洁，无嵌套 Java 脚本）】 -->
<%@ taglib prefix="c" uri="http://java.sun.com/jsp/jstl/core" %>
<ul>
    <c:forEach var="student" items="${students}">
        <li>学生姓名：<c:out value="${student}" /></li>
    </c:forEach>
</ul>
```

### JSP 的 9 大内置对象（超高频简答！PPT 重点列了常用 5 个）

JSP 有 9 大内置对象 ，它们由 服务器自动创建，无需手动实例化（不用 new） 即可直接在 JSP 页面中使用：

| 内置对象名 | 重要程度 | 功能说明（简答原话） |
| --- | --- | --- |
| request | ★ PPT重点5个 | 封装客户端的 HTTP 请求信息 ，用于获取表单参数（ getParameter ）、请求头、请求域数据等。 |
| response | ★ PPT重点5个 | 封装服务器的 HTTP 响应信息 ，用于设置状态码、响应头、重定向及向客户端输出内容。 |
| session | ★ PPT重点5个 | 代表 一个用户会话 ，用于在 同一个用户的不同请求之间 共享和存储数据（如登录态）。 |
| application | ★ PPT重点5个 | 代表 整个 Web 应用程序的上下文 （ServletContext），用于在 所有用户和会话之间 共享全局数据。 |
| out | ★ PPT重点5个 | 代表 输出流对象 ，用于向客户端浏览器输出 HTML、文本或其他数据。 |
| pageContext | 补充其余4个 | 页面上下文对象，管理当前 JSP 页面属性，并可通过它获取其余 8 个内置对象。 |
| config | 补充其余4个 | Servlet 配置对象（ ServletConfig ），获取当前 JSP/Servlet 的初始化参数。 |
| page | 补充其余4个 | 代表当前 JSP 页面翻译后的 Servlet 实例对象本身（相当于 Java 中的 this ）。 |
| exception | 补充其余4个 | 封装运行抛出的异常对象（仅在 isErrorPage="true" 的错误处理页中可用）。 |

## 2.3 Servlet 核心概念、编码实现与调用映射

### 2.3.1 自定义 Servlet 编码实现（完整结构 + 登录案例）

编写自定义 Servlet 的核心是： 先继承 HttpServlet ，然后集中重写 doGet() 或 doPost() 方法 （必要时可重写 init(ServletConfig config) 和 destroy() ）。

```
import java.io.*;                           // 导入 IO 流（PrintWriter、IOException）
import javax.servlet.*;                     // 导入 Servlet 核心接口（ServletConfig、ServletException）
import javax.servlet.annotation.WebServlet; // 导入 @WebServlet 注解
import javax.servlet.http.*;                // 导入 HttpServlet、HttpServletRequest、HttpServletResponse

@WebServlet("/login")                       // 【注解映射】访问 http://localhost:8080/项目名/login 自动调用此类
public class LoginServlet extends HttpServlet {
    @Override
    public void init(ServletConfig config) throws ServletException {
        // 可选：Servlet 初始化方法（只执行 1 次）
    }
    @Override
    protected void doGet(HttpServletRequest request, HttpServletResponse response) throws IOException {
        // 1. 设置响应类型与字符编码，防止中文乱码（Web2 案例中也用了 response.setCharacterEncoding("GB18030")）
        response.setContentType("text/html;charset=UTF-8");
        PrintWriter out = response.getWriter();              // 2. 获取字符输出流
        String username = request.getParameter("username");  // 3. 获取前端传入的 username 参数
        String password = request.getParameter("password");  // 4. 获取前端传入的 password 参数
        out.println("<p>用户名: " + username + "</p>");       // 5. 向浏览器动态输出 HTML
        out.println("<p>密码: " + password + "</p>");
    }
    @Override
    protected void doPost(HttpServletRequest request, HttpServletResponse response) throws IOException {
        doGet(request, response);           // POST 请求统一委托给 doGet() 处理
    }
    @Override
    public void destroy() {
        // 可选：容器关闭销毁 Servlet 时调用（只执行 1 次）
    }
}
```

### 2.3.2 调用（映射）Servlet 程序的 2 种方式

| 映射方式 | 配置写法 | 原理与说明 |
| --- | --- | --- |
| 方式一：使用注解 （Servlet 3.0+ 推荐） | @WebServlet("/login") 直接加在 Servlet 类上方 | 告诉 Servlet 容器（如 Tomcat），当用户访问路径 /项目名/login 时，自动调用该 Servlet 类。简洁直观。 |
| 方式二：使用 web.xml （传统 XML 配置） | 在 WEB-INF/web.xml 中配对写： ① <servlet> （声明名称与全类名） ② <servlet-mapping> （绑定 URL） | 解耦访问路径与 Java 代码，修改 URI 无需重编译代码。 上下两个 <servlet-name> 必须完全一致！ |

```
<?xml version="1.0" encoding="UTF-8"?>
<web-app xmlns="http://xmlns.jcp.org/xml/ns/javaee" version="3.1">
    <!-- 1. 声明 Servlet：定义内部名字和全限定类名 -->
    <servlet>
        <servlet-name>HelloServlet</servlet-name>
        <servlet-class>com.example.LoginServlet</servlet-class>
    </servlet>
    <!-- 2. 配置访问路径：把内部名字映射到 URL -->
    <servlet-mapping>
        <servlet-name>HelloServlet</servlet-name>
        <url-pattern>/hello</url-pattern>
    </servlet-mapping>
</web-app>
```

## 2.4 Servlet 生命周期与完整执行过程（必背简答！）

Servlet 的整个生命周期完全由 Web 容器（如 Tomcat） 管理，分为 初始化、执行调用、销毁 3 大阶段（PPT 图示细化为 8 步）：

JSP + Servlet 开发 4 步流程（IDEA，Web1 Slide 12）： ① 创建 Maven Web 项目（ Maven archetype -> webapp ）→ ② 在 pom.xml 中添加 Servlet 和 JSP 依赖 → ③ 分别编写 JSP 与 Servlet 代码 → ④ 配置本地 Tomcat 服务器并运行。

## 2.5 Servlet 三大高级特性与 Filter 过滤器详解

### Filter 过滤器工作原理、接口 3 方法与代码实现（Web1 Slides 14–15）

- 拦截过程（过滤器链 FilterChain）： 当客户端向服务器请求时，服务器按过滤规则检查；若匹配，则对请求过滤（数据检查、权限验证），并 依次通过过滤器链（过滤器1 → 过滤器2 → … → 过滤器n） 交给目标处理程序（HTML/JSP/Servlet）；响应返回时 逆序 穿过过滤器链回到客户端。
- 创建规则： 自定义 Filter 必须实现 javax.servlet.Filter 接口，该接口定义了 3 个方法 ： init(FilterConfig config) ：初始化方法（容器启动加载过滤器时调用 1 次）； doFilter(ServletRequest request, ServletResponse response, FilterChain chain) ：核心过滤方法；调用 chain.doFilter(request, response) 表示 放行请求 给下一个过滤器或目标资源；不调用则中断拦截； destroy() ：销毁方法（容器关闭卸载时调用 1 次）。
- 注解配置路径： @WebFilter("/*") 拦截所有请求；改为 @WebFilter("/*.jsp") 则只对 JSP 页面拦截生效。

```
@WebFilter("/*") // 拦截所有请求（若改为 "/*.jsp" 则只拦截 JSP 页面）
public class LoginFilter implements Filter {
    @Override
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        HttpServletRequest req = (HttpServletRequest) request;     // 转为 HTTP 请求对象
        HttpServletResponse resp = (HttpServletResponse) response; // 转为 HTTP 响应对象
        HttpSession session = req.getSession(false);               // 获取现有会话（无会话则返回 null）
        User currentUser = (session != null) ? (User) session.getAttribute("User") : null;
        if (currentUser != null) {
            chain.doFilter(request, response);                     // 已登录 → 放行请求！
        } else {
            resp.sendRedirect(req.getContextPath() + "/login.jsp?error=nologin"); // 未登录 → 重定向到登录页
        }
    }
}
```

## 2.6 JavaBean 规范、改进三层模式与完整用户登录案例

- JSP + Servlet + JavaBean 改进模式（Web1 Slide 25）： 核心改进点在于 将业务逻辑与数据访问逻辑彻底分离 ： • Web 层： Servlet（控制层） + JSP（视图层）； • 业务层（Service）： 封装核心业务规则（如登录验证、非空校验、权限判断）， 不关心数据如何存取 ； • 数据访问层（DAO）： 专注数据库 CRUD 操作，对外提供统一接口，内部可使用 JDBC、MyBatis 等技术实现。

```
// 【第 1 层：login.jsp】表单提交给 action="login"，method="post"
// <form action="login" method="post">
//   用户名：<input type="text" name="username" required>
//   密  码：<input type="password" name="password" required>
//   <input type="submit" value="登 录">
// </form>

// 【第 2 层：LoginServlet（控制层）】接收参数 → 调 Service → 成功转发 / 失败重定向
@WebServlet("/login")
public class LoginServlet extends HttpServlet {
    private UserService userService = new UserServiceImpl(); // 传统模式硬编码 new（这也是 Spring 要解决的痛点！）
    protected void doPost(HttpServletRequest request, HttpServletResponse response) throws ServletException, IOException {
        String username = request.getParameter("username");
        String password = request.getParameter("password");
        User validUser = userService.login(username, password);
        if (validUser != null) {
            request.setAttribute("currentUser", validUser);  // 把用户对象存入 request 域
            request.getRequestDispatcher("/success.jsp").forward(request, response); // 【请求转发】带数据跳转
        } else {
            response.sendRedirect(request.getContextPath() + "/login.jsp?error=1");  // 【重定向】跳转回登录页
        }
    }
}

// 【第 3 层：UserServiceImpl（业务层）】非空判断 + 调用 DAO 查库 + 密码比对
public class UserServiceImpl implements UserService {
    private UserDao userDao = new UserDaoImpl();
    public User login(String username, String password) {
        if (username == null || username.isEmpty() || password == null || password.isEmpty())
            throw new IllegalArgumentException("用户名或密码不能为空");
        User user = userDao.findByUsername(username);        // 调 DAO 查数据库
        if (user == null || !user.getPassword().equals(password)) return null; // 用户不存在或密码错
        return user;
    }
}

// 【第 4 层：UserDaoImpl（数据访问层）】使用 JDBC 查询 user 表（详细 JDBC 写法见第四部分！）
```

### 对比考点 请求转发（forward） vs 重定向（sendRedirect）

| 对比维度 | 请求转发（ forward ） | 重定向（ sendRedirect ） |
| --- | --- | --- |
| Servlet 写法 | request.getRequestDispatcher("/success.jsp").forward(request, response); | response.sendRedirect(request.getContextPath() + "/login.jsp?error=1"); |
| Spring MVC 写法 | return "forward:/user/list"; | return "redirect:/user/login"; |
| 发生位置与次数 | 发生在 服务器端 内部跳转，浏览器只发 1 次 HTTP 请求。 | 发生在 客户端 ，服务器返回 302 通知浏览器重新发起第 2 次 请求。 |
| 浏览器地址栏 | 不变 （仍显示原 URL）。 | 改变 （变为新跳转的 URL）。 |
| request/Model 数据 | 可以携带共享 （处于同一次 request 作用域）。 | 默认不携带 （开启了新的 request，只能通过 URL 拼参或 Session 传值）。 |

## 2.7 Tomcat 服务器、Web 工程目录结构与 WAR 发布（Web2 全考点）

- 安装前提： 先安装 Java SE 环境，配置 JAVA_HOME 和 PATH 环境变量。默认端口 8080 。
- Web 工程标准目录结构（Web2 Slide 10）： Java Resources: src ：放置 Java 源代码（Servlet 等 Java 类）； WebContent （Maven 项目中为 src/main/webapp ）：放置 HTML、JSP、图片、视频等静态与页面资源； WEB-INF 目录：受服务器保护， 非常重要，不能删除，也不能重命名 （浏览器不能直接通过 URL 访问其内部文件）； WEB-INF/lib ：放置外部 Java 库文件（JAR 包，如数据库驱动包）； WEB-INF/web.xml ：站点部署描述配置文件，提供 8 类配置 ：Error Pages、Filter Mappings、Filters、Listeners、References、Servlet Mappings、Servlets、Welcome Pages。
- Web 站点发布（部署）步骤（Web2 Slides 18–19）： ① 导出工程为 .war 文件（Export → WAR file）；② 将 .war 文件拷贝到 Tomcat 安装目录下的 webapps 文件夹；③ 运行 Tomcat 安装目录下 bin/startup.bat 启动服务器。

## 2.8 Servlet 模块高频简答题标准答题库（10 题直接照抄！）

## 第三部分：Spring 与 Spring MVC 核心知识（简答题核心 · Web3 & Web4 + 教材核心全收录）

本部分 100% 无删减 覆盖 Web3（Spring 入门） 、 Web4（Spring MVC） 全部 83 页课件（含 2 张原图全表），并补充配套电子教材《Spring Boot + Vue.js 企业级管理系统实战》中必考的 AOP 7 大术语与 5 种通知、Bean 生命周期、Spring 事务隔离级别与传播机制、多拦截器执行顺序 ，确保极细简答题滴水不漏！

## 3.1 传统 Java EE 开发的 3 大痛点与 Spring 的优势

- Spring 框架简介： 于 2003 年 推出，核心目标是 “解决 Java EE 开发的复杂性” 。
- 两大核心技术： ① IoC（控制反转） ：解耦对象依赖；② AOP（面向切面编程） ：提取日志、事务等通用逻辑。
- Spring 的 3 大优势（三个维度）： ① 解耦 （IoC 容器管理对象创建与依赖，避免硬编码 new）；② 提效 （AOP 提取日志、事务等通用逻辑，减少重复代码）；③ 整合 （无缝对接 MyBatis、Spring MVC、Redis 等框架，形成一站式开发解决方案）。

## 3.2 Spring 的体系结构（Web3 Slide 8 原图全表！）

Spring 是一个 分层架构的生态体系 ，覆盖从持久层到表现层的全链路解决方案，包含 5 大模块分类 ：

| 模块分类 | 核心模块 | 功能说明（课件原图原文） |
| --- | --- | --- |
| 核心容器 | Core 、 Beans 、 Context | 提供 IoC 容器支持 ，负责对象创建、依赖注入； Context 模块扩展容器功能（如国际化、事件）。 |
| 切面编程 | AOP 、 Aspects | 实现 AOP 功能 ，支持日志、事务等横切逻辑的提取与织入。 |
| 数据访问 | JDBC 、 ORM 、 Transactions | 封装 JDBC 操作，整合 MyBatis/Hibernate，提供 声明式事务管理 。 |
| Web 支持 | Web 、 Web MVC | 支持 Web 开发，提供 Spring MVC 框架 ，实现 MVC 分层。 |
| 测试支持 | Test | 整合 JUnit，支持 Spring 容器下的单元测试。 |

## 3.3 Spring 核心概念：IoC（控制反转）、DI（依赖注入）与 Bean 生命周期

## 3.4 通过 IoC 容器创建 Bean 对象的 2 大方式（XML 4 种 & 注解）

### 方式一：基于 XML 配置（applicationContext.xml，共 4 种创建方法，Web3 Slides 12–16）

- 无参构造创建（默认，最常用）： Spring 自动调用所配置类的无参构造方法。 <bean id="user" class="com.jr.pojo.User"/>
- 有参构造创建： 用 <constructor-arg> 传参；构造方法重载时可用 type 指定参数类型。 <bean id="userWithParam" class="com.jr.pojo.User"> <constructor-arg name="name" value="李四"/> <constructor-arg name="age" value="25"/> </bean> <bean id="userWithType" class="com.jr.pojo.User"> <constructor-arg type="java.lang.String" value="赵六"/> <constructor-arg type="int" value="35"/> </bean>
- 实例工厂创建： 先创建工厂对象 Bean，再用 factory-bean + factory-method 调用非静态工厂方法生成目标对象。 <bean id="userFactory" class="com.jr.factory.UserInstanceFactory"/> <bean id="userByInstanceFactory" factory-bean="userFactory" factory-method="createUser"/>
- 静态工厂创建（无需创建工厂对象）： 直接用 class + factory-method 调用工厂类的 static 方法。 <bean id="userByStaticFactory" class="com.jr.factory.UserStaticFactory" factory-method="createUser"/>

XML 开发 4 步： ① Maven 引入 spring-context 依赖 → ② 创建 POJO 实体类 → ③ 建 applicationContext.xml → ④ 加载容器并获取对象： ApplicationContext context = new ClassPathXmlApplicationContext("applicationContext.xml"); User user = (User) context.getBean("user"); 。

### 方式二：基于注解创建（企业开发主流！Web3 Slides 17–18）

- 步骤 1（开启注解扫描）： 在 applicationContext.xml 中引入 context 命名空间并写 <context:component-scan base-package="com.jr"/> （扫描 com.jr 及所有子包）。
- 步骤 2（注解声明 Bean）： 在类上加 @Component ，默认 Bean id 为 类名首字母小写 （如 User → "user" ），也可手动指定 @Component("myCustomUser") 。
- @Component 的 3 个衍生注解（功能完全相同，仅用于语义化分层区分，必考！）： @Controller （Controller 控制层）、 @Service （Service 业务层）、 @Repository （DAO 数据访问层）。

## 3.5 Bean 的 6 种作用域（Web3 Slide 19 原图全表！）

Bean 的作用域设置对象的“存活规则”。Spring 共提供 6 种作用域 ，其中 singleton （单例） 和 prototype （原型） 最核心：

| 作用域名称 | 说明（课件原图原文） | 适用场景 |
| --- | --- | --- |
| singleton | 默认值！ 容器中 只存在一个实例 ，所有请求共享（单例模式）。 | 无状态对象（如 Service、Dao） |
| prototype | 每次 getBean() 都创建新实例 （原型模式）。 | 有状态对象（如 POJO、Request） |
| request | Web 环境中， 每个 HTTP 请求 创建一个实例，请求结束后销毁。 | Web 请求相关对象 |
| session | Web 环境中， 每个 HTTP Session 创建一个实例，Session 过期后销毁。 | 会话相关对象（如用户信息） |
| application | Web 环境中， 整个 Web 应用 共享一个实例，应用停止后销毁。 | 全局配置对象 |
| globalSession | Portlet 环境中，全局 Session 共享一个实例（极少用）。 | Portlet 应用 |

配置作用域 2 种方式： XML 写 <bean id="userPrototype" class="com.jr.pojo.User" scope="prototype"/> ；注解在类上加 @Component 和 @Scope("prototype") 。

## 3.6 依赖注入（DI）实现与 @Autowired / @Resource / @Qualifier 对比

- XML 方式： ① 手动装配 <constructor-arg ref="userDao"/> ；② 自动装配 autowire="byType" （Spring 通过反射自动按类型查找匹配的 Bean，id 无需与属性名一致）。
- 注解方式： ① 属性注入（字段上加 @Autowired ）；② 构造器注入（构造器上加 @Autowired ； 单构造器时 Spring 4.3+ 可省略 @Autowired ）。

| 注解 | 来源 | 默认匹配规则与降级策略 | 核心作用与属性 |
| --- | --- | --- | --- |
| @Autowired | Spring 专属 | 默认按 byType （按类型） ；同类型有多个 Bean 时才退而按变量名（ byName ）；仍冲突抛 NoUniqueBeanDefinitionException 。 | 标在成员变量、构造方法、普通方法上自动注入。 |
| @Resource | JDK 标准 | 默认按 byName （按名称） ；按名称找不到才降级按类型（ byType ）装配。 | 核心属性： name （按名）、 type （按类型）。 |
| @Qualifier | Spring 消歧 | 必须与 @Autowired 配合使用！ | 多同类型 Bean 冲突时显式指定 Bean 名称精准装配。 |

```
// 解决多实现类冲突（NoUniqueBeanDefinitionException）的 2 种标准写法（Web3 Slide 26）：
@Autowired @Qualifier("vipUserDaoImpl") private UserDao userDao; // 方式1：@Autowired + @Qualifier
@Resource(name = "vipUserDaoImpl")      private UserDao vipDao;  // 方式2：直接用 @Resource(name="...")
```

## 3.7 AOP（面向切面编程）与 Spring 声明式事务详解（教材第10、12章必背！）

### 3.7.1 AOP 7 大核心术语与 5 种通知类型（极细简答“请说出什么是XXX”必考！）

| AOP 核心术语 | 标准简答定义 |
| --- | --- |
| 切面（Aspect） | 横切关注点模块化后的类（ 切面 = 切点 + 通知 ），用 @Aspect + @Component 标注。 |
| 连接点（JoinPoint） | 程序执行过程中 可以被拦截增强的候选点 （在 Spring AOP 中指目标类的所有方法调用）。 |
| 切点（Pointcut） | 通过表达式（如 execution(* com.example.service.*.*(..)) ） 精准筛选出哪些连接点要被增强 。 |
| 通知（Advice） | 切面在切点处执行的 具体增强代码与执行时机 ，共 5 种类型 ： ① @Before （前置通知：目标方法前）；② @After （后置/最终通知：无论是否异常都在方法后）；③ @AfterReturning （返回后通知：正常返回后）；④ @AfterThrowing （异常通知：抛异常时）；⑤ @Around （环绕通知：最强大，可控制目标方法是否执行及修改返回值，通过 pjp.proceed() 放行） 。 |
| 目标对象（Target） | 被一个或多个切面增强（被代理）的原始业务对象（如 UserServiceImpl ）。 |
| 代理对象（Proxy） | AOP 框架为目标对象动态生成的包装对象，外界调用时实际执行的是代理对象。 |
| 织入（Weaving） | 把切面应用到目标对象并创建代理对象的过程（Spring AOP 在 运行时 织入）。 |

### 3.7.2 Spring 声明式事务 @Transactional（ACID、4 种隔离级别、传播机制）

- 事务 ACID 4 大特性： 原子性（Atomicity） 要么全成要么全回滚； 一致性（Consistency） 数据守恒； 隔离性（Isolation） 并发事务互不干扰； 持久性（Durability） 提交后永久生效。
- @Transactional 用法： 标在 Service 类或方法上（底层由 Spring AOP 实现非侵入式事务）。默认只对 RuntimeException 和 Error 回滚；若要对所有受检异常也回滚需写 @Transactional(rollbackFor = Exception.class) ；可设超时 timeout = 5 （秒）。
- 4 种事务隔离级别（并发问题：脏读、不可重复读、幻读）： ① READ_UNCOMMITTED （读未提交：全都有）；② READ_COMMITTED （读已提交：防脏读，Oracle 默认）；③ REPEATABLE_READ （可重复读：防脏读与不可重复读，MySQL InnoDB 默认） ；④ SERIALIZABLE （串行化：全防止，性能最低）。
- 常用事务传播机制（ propagation ）： REQUIRED （默认 ：有事务就加入，没有就新建）； REQUIRES_NEW （无论有无都挂起旧事务、开启独立新事务）； SUPPORTS （有则加入，无则非事务执行）； MANDATORY （必须有事务否则报错）； NEVER （必须无事务否则报错）。

## 3.8 Spring MVC 工作原理、6 步工作流程与 5 大核心组件（必背！）

### Spring MVC 6 步工作流程（Web4 Slide 4 原话）

- 请求拦截： 客户端请求均提交到前端控制器 DispatcherServlet ；
- 处理器映射： DispatcherServlet 调用处理器映射器（ HandlerMapping ），根据请求的 URL、请求方法等信息寻找相应的处理器 Controller ；
- 提交请求： DispatcherServlet （经处理器适配器 HandlerAdapter ）将请求提交到 Controller ；
- 业务处理与返回： Controller 调用业务逻辑处理后，返回包含模型数据和视图名称的 ModelAndView 对象；
- 视图解析： DispatcherServlet 寻找一个或多个视图解析器（ ViewResolver ），解析为具体的视图对象（如 JSP、Thymeleaf 模板等）；
- 视图渲染： 视图负责将结果显示到客户端。

### Spring MVC 5 大核心组件（Web4 Slide 5 原话）

| 核心组件 | 职责定义（请说出什么是 XXX 直接照抄！） |
| --- | --- |
| DispatcherServlet （前端控制器） | 整个框架的 “大脑”和唯一入口 ，负责接收请求、分发请求以及协调其他组件工作。 |
| HandlerMapping （处理器映射器） | 负责建立 HTTP 请求与 Controller 之间的映射关系 （决定某请求交给哪个方法处理）。 |
| HandlerAdapter （处理器适配器） | 负责对 Controller 中方法的调用，包括 传入参数解析、类型转换和方法调用 。 |
| Handler / Controller （处理器） | 负责调用 Service 层完成业务逻辑处理，并返回结果。 |
| ViewResolver （视图解析器） | 负责将 “逻辑视图名称”解析为真正的物理页面路径 并渲染。公式： 物理路径 = prefix + 逻辑视图名 + suffix 。 |

## 3.9 Spring MVC 核心配置与开发流程（Web4 第2章完整代码）

传统 Spring MVC 5 步流程： ① 建 Maven Web 项目（ maven-archetype-webapp ）→ ② pom.xml 引入 spring-webmvc 和 javax.servlet-api → ③ 配置 web.xml 与 springmvc-servlet.xml （名字与 <servlet-name> 保持一致，只管 Web 层 Bean）→ ④ 编写 Controller 与 JSP → ⑤ 配置 Tomcat 运行。

```
<!-- 【web.xml】配置前端控制器拦截所有请求 -->
<servlet>
    <servlet-name>springmvc</servlet-name> <!-- 对应 springmvc-servlet.xml -->
    <servlet-class>org.springframework.web.servlet.DispatcherServlet</servlet-class>
    <load-on-startup>1</load-on-startup>   <!-- 1 表示随 Tomcat 启动立即初始化 -->
</servlet>
<servlet-mapping>
    <servlet-name>springmvc</servlet-name>
    <url-pattern>/</url-pattern>           <!-- 拦截所有请求（不含 .jsp） -->
</servlet-mapping>

<!-- 【springmvc-servlet.xml】4 大核心配置 -->
<mvc:annotation-driven />                               <!-- 1. 开启 Spring MVC 注解驱动 -->
<context:component-scan base-package="controller"/>     <!-- 2. 扫描控制器类注册为 Bean -->
<bean class="org.springframework.web.servlet.view.InternalResourceViewResolver"> <!-- 3. 视图解析器 -->
    <property name="prefix" value="/WEB-INF/jsp/" />    <!-- 前缀 -->
    <property name="suffix" value=".jsp" />             <!-- 后缀：拼成 /WEB-INF/jsp/login.jsp -->
</bean>
<mvc:resources mapping="/static/**" location="/static/" /> <!-- 4. 放行静态资源（/** 匹配任意多级路径） -->
```

## 3.10 基于注解的控制器、参数接收（7种）、返回值与异常处理

- @Controller ：将 Java 类标记为 Web 控制器，被 DispatcherServlet 识别并自动实例化放入 IoC 容器。
- @RequestMapping ：核心路由映射注解，可标在 类上（父路径） 和 方法上（子路径） ， 真实路径 = 类路径 + 方法路径 。不写 method 默认支持所有 HTTP 方法；简写注解： @GetMapping 、 @PostMapping 、 @PutMapping 、 @DeleteMapping 。

| 参数接收方式 | 写法示例 | 适用场景与要求 |
| --- | --- | --- |
| 1. Servlet API | login(HttpSession s, HttpServletRequest req) | 直接操作原生请求/会话作用域。 |
| 2. 实体 Bean | login(UserForm user) | 反射调用 setter 自动封装； 前提：属性名必须与请求参数名相同 。 |
| 3. 基本类型形参 | register(String uname, String upass) | 前后端参数名一致的 GET/POST 请求。 |
| 4. @RequestParam | register(@RequestParam("userName") String uname) | 前后端参数名不一致 时绑定 GET/POST 表单或 ? 查询参数。 |
| 5. @PathVariable | @GetMapping("/user/{id}") getUser(@PathVariable("id") Integer userId) | 提取 URL 路径 / 中间的数据 （不是 ? 后参数）， RESTful 核心体现 ；须用 {} 占坑（同名可省括号名）。 |
| 6. @ModelAttribute | ① 参数级： register(@ModelAttribute("user") User u) ② 方法级： @ModelAttribute("provinces") List load() | ① 参数级同实体 Bean 绑定；② 方法级：在控制器所有方法执行前优先执行 ，返回值放入 Model（如预加载省份下拉框）。 |
| 7. @RequestBody | @PostMapping("/register") register(@RequestBody UserDTO user) | 将前端 JSON 字符串反序列化为 Java 对象（JSON key 须与属性名一致）。 3个前提：① 必须 POST/PUT；② 请求头 Content-Type: application/json （表单不能用）；③ 引入 Jackson（ jackson-databind ）依赖 。 |

JSON 两种数据组织方式（Web4 Slides 26–27）： ① 对象（Object） ： {} 包裹的 key:value （key 必为 String），对应 Java POJO/Map；② 数组（Array） ： [] 包裹的有序值，对应 Java List/数组。

### Controller 返回值两大模式 + 数据校验与全局异常处理

- 模式一 · 页面跳转模式（走 ViewResolver）： 返回逻辑视图 String （如 "user/index" ）；特殊前缀绕过视图解析器： "forward:/user/list" （转发，可带 Model）和 "redirect:/user/login" （重定向，URL 变，默认不带 Model）；通过形参 Model model 的 model.addAttribute("k", v) 向 JSP 传值（JSP 用 \${k} 取）。
- 模式二 · 数据返回模式（前后端分离，跳过 ViewResolver）： ① @ResponseBody （标在类或方法上，经 Jackson 自动转 JSON 写响应体）；② @RestController （标在类上，等价于 @Controller + @ResponseBody ）；③ ResponseEntity<T> （精准控制状态码 200/201/404/500 + 响应头 + 响应体）。
- 校验与全局异常（Web4 Slides 35–36）： @Valid 触发 Validation 字段校验（ @NotBlank/@NotNull/@Email/@Size ）； @ControllerAdvice / @RestControllerAdvice （= @ControllerAdvice + @ResponseBody ）定义全局异常处理类； @ExceptionHandler(异常类.class) 捕获指定异常（如校验失败 MethodArgumentNotValidException ）。 3步链路： Controller 抛异常 → DispatcherServlet 捕获并匹配 @ExceptionHandler → 执行并返回结果。

```
@RestControllerAdvice // 全局异常处理类（返回 JSON）
public class GlobalExceptionHandler {
    @ExceptionHandler(MethodArgumentNotValidException.class) // 专门拦截 @Valid 校验失败异常
    public String handleValidException(MethodArgumentNotValidException e) {
        return e.getBindingResult().getFieldError().getDefaultMessage(); // 返回 @NotBlank(message="...") 里的提示语
    }
    @ExceptionHandler(Exception.class) // 兜底拦截其他所有异常
    public String handleException(Exception e) { return "服务器异常：" + e.getMessage(); }
}
```

## 3.11 表单标签库与数据绑定（Web4 第4章）

- JSP 声明指令： <%@ taglib prefix="form" uri="http://www.springframework.org/tags/form" %> ；包含 form、input、password、hidden、textarea、checkbox、checkboxes、radiobutton、radiobuttons、select、option、options、errors 等标签， 最大优势是具备数据绑定能力 。
- <form:form modelAttribute="user" method="post" action="user/save"> ：进入页面前 Controller 必须先 model.addAttribute("user", new User()) ，否则报错； <form:checkboxes path="friends" items="\${friendList}"/> 可按集合自动生成整组复选框，比多个 <form:checkbox> 更高效。

## 3.12 拦截器（Interceptor）与过滤器（Filter）终极对比（必考！）

- 自定义拦截器须实现 HandlerInterceptor 接口，3 个方法与触发时机： ① preHandle ：Controller 执行 前 （返回 true 放行， false 中断请求）； ② postHandle ：Controller 执行 后、视图渲染前 （可修改 ModelAndView ）； ③ afterCompletion ： 整个请求完成（视图渲染后） 调用，无论成败都执行（资源清理/耗时日志）。
- 多拦截器执行顺序（教材 12.2 节高频细节！）： 若有拦截器 1 和拦截器 2： 1.preHandle → 2.preHandle → Controller → 逆序 2.postHandle → 1.postHandle → 视图渲染 → 逆序 2.afterCompletion → 1.afterCompletion 。

| 对比维度 | 过滤器（Filter · Servlet 规范） | 拦截器（Interceptor · Spring MVC） |
| --- | --- | --- |
| 规范/底层 | Servlet 规范（ javax.servlet.Filter ），依赖 Web 容器。 | Spring MVC 框架（ HandlerInterceptor ），AOP 思想实现。 |
| 作用范围 | 作用于 所有请求 （含静态资源、HTML、JSP、Servlet），在进入 Servlet 前后执行。 | 仅作用于 Spring MVC 的 Controller 方法 ，在 DispatcherServlet 之后触发。 |
| 访问 Spring 容器 | 无法访问 Spring Bean 及 Controller 参数。 | 可注入 Spring Service/Bean 、获取 Controller 信息、操作 ModelAndView 。 |
| 适用场景 | 全局通用处理： 中文编码、跨域 CORS、XSS 安全过滤。 | 业务相关处理： 登录校验、权限控制、用户上下文管理。 |
| 核心方法 | init() 、 doFilter() （ chain.doFilter 放行）、 destroy() | preHandle() （返回 boolean）、 postHandle() 、 afterCompletion() |

## 3.13 Spring & Spring MVC 高频简答题标准答题库（11 题直接照抄！）

## 第四部分：JDBC 零基础编程题全攻略（编程题必考 · Web1 第5节 + 双生活实战）

JDBC 是本次测验 手写编程题 的核心范围之一！本部分涵盖 JDBC 概念、5 步曲骨架、 增删改查 + 事务逐行保姆级注释模板 ，并提供 2 套完整生活应用题手写示范 （校园图书管理 + 校园一卡通/银行账户转账）与考场万能换壳表。

## 4.1 JDBC 核心概念、两层架构与核心 API 类清单

| 核心类 / 接口 | 大白话作用说明（手写必用到） |
| --- | --- |
| DriverManager | 驱动管理类，核心方法 getConnection(url, user, pwd) 用来 创建并返回数据库连接 。 |
| Connection | 数据库连接对象（相当于打通了 Java 到 MySQL 的“电话线”），负责创建 PreparedStatement 以及管理事务（ setAutoCommit/commit/rollback ）。 |
| Statement | 执行 不带参数 的简单静态 SQL（有 SQL 注入风险，考场尽量不用）。 |
| PreparedStatement | 【考场首选！】 执行 带或不带 ? 占位符的预编译 SQL ，彻底防止 SQL 注入、支持参数类型绑定、执行效率高。 |
| CallableStatement | 用于调用数据库的 存储过程 （简答记住名字与作用即可）。 |
| ResultSet | 保存 SELECT 查询返回的 结果集（相当于一张内存子表） ，通过 rs.next() 逐行移动指针并用 rs.getXxx("列名") 取值。 |

## 4.2 JDBC 访问数据库标准 5 步曲（编程题骨架！）

| 标准步骤 | 固定代码写法 | 零基础白话说明与考场要点 |
| --- | --- | --- |
| 第 1 步： 加载数据库驱动 | Class.forName("com.mysql.cj.jdbc.Driver"); | 把 MySQL 8 驱动类加载进内存（前提：将驱动 jar 放到 WEB-INF/lib 或在 pom.xml 引入 mysql-connector-j 依赖）。须捕获 ClassNotFoundException 。 |
| 第 2 步： 建立数据库连接 | Connection conn = DriverManager.getConnection(url, username, password); | URL 固定语法： jdbc:mysql://localhost:3306/数据库名?useSSL=false&serverTimezone=UTC （主机名:端口/数据库名）。 |
| 第 3 步： 创建执行对象并执行 SQL | PreparedStatement pstmt = conn.prepareStatement(sql); pstmt.setString(1, "值"); 查： ResultSet rs = pstmt.executeQuery(); 增删改： int rows = pstmt.executeUpdate(); | 3 个执行方法对比： ① executeQuery() ：专用于 SELECT ，返回 ResultSet ； ② executeUpdate() ：专用于 INSERT/UPDATE/DELETE ，返回 int 受影响行数； ③ execute() ：通用方法，返回 boolean 。 |
| 第 4 步： 检索处理结果集 | while (rs.next()) { String name = rs.getString("name"); } | 仅 SELECT 有此步。查单条用 if (rs.next()) ，查多条用 while (rs.next()) ，通过 rs.getInt/getLong/getString/getDouble("列名") 读取各列。 |
| 第 5 步： 关闭连接释放资源 | rs.close(); pstmt.close(); conn.close(); 或 try (Connection ...; PreparedStatement ...) | 传统写法须按 先开后关 顺序在 finally 关闭； 强烈推荐用 try-with-resources （把连接和语句写在 try(...) 括号里），结束自动关闭绝不漏写！ |

## 4.3 【万能手写模板】JDBC 增删改查 + 事务（逐行保姆级注释）

```
import java.sql.*;          // 【必写】导入 JDBC 全部核心类
import java.util.*;         // 导入 List、ArrayList 等集合工具

public class JdbcTemplateDemo {
    // ===== 1. 定义数据库连接常量（考场只需把 test_db 改成题目给的数据库名！） =====
    private static final String DRIVER = "com.mysql.cj.jdbc.Driver"; // MySQL 8.x 驱动全类名
    private static final String URL = "jdbc:mysql://localhost:3306/test_db?useSSL=false&serverTimezone=UTC";
    private static final String USER = "root";       // 数据库用户名
    private static final String PASS = "123456";     // 数据库密码

    static { // 静态代码块：类加载时自动注册驱动一次，省得每个方法都重复写 Class.forName
        try {
            Class.forName(DRIVER);                   // 【第1步】加载 MySQL JDBC 驱动
        } catch (ClassNotFoundException e) {
            throw new RuntimeException("数据库驱动加载失败", e);
        }
    }

    // ===== 【模板 1：新增 INSERT】向 users 表插入一条记录，返回是否成功 =====
    public boolean insertUser(String username, String password, int age) {
        String sql = "INSERT INTO users(username, password, age) VALUES(?, ?, ?)"; // 有几个字段就写几个 ?
        try (Connection conn = DriverManager.getConnection(URL, USER, PASS);       // 【第2步】建立连接
             PreparedStatement pstmt = conn.prepareStatement(sql)) {               // 【第3步】预编译 SQL
            pstmt.setString(1, username);            // 第 1 个 ? 传字符串
            pstmt.setString(2, password);            // 第 2 个 ? 传字符串
            pstmt.setInt(3, age);                    // 第 3 个 ? 传整数
            int rows = pstmt.executeUpdate();        // 执行增删改用 executeUpdate()，返回受影响行数
            return rows > 0;                         // 行数 > 0 说明插入成功
        } catch (SQLException e) {
            e.printStackTrace();
            return false;
        } // try 结束自动执行第 5 步：关闭 pstmt 和 conn！
    }

    // ===== 【模板 2：修改 UPDATE】根据用户名修改密码（对应 Web1 Slide 23） =====
    public int updatePassword(String username, String newPwd) {
        String sql = "UPDATE users SET password = ? WHERE username = ?";
        try (Connection conn = DriverManager.getConnection(URL, USER, PASS);
             PreparedStatement pstmt = conn.prepareStatement(sql)) {
            pstmt.setString(1, newPwd);              // 第 1 个 ? 对应 SET password = ?
            pstmt.setString(2, username);            // 第 2 个 ? 对应 WHERE username = ?
            int rows = pstmt.executeUpdate();        // 执行更新
            System.out.println("更新成功，受影响行数: " + rows);
            return rows;
        } catch (SQLException e) { e.printStackTrace(); return 0; }
    }

    // ===== 【模板 3：删除 DELETE】根据主键 id 删除记录 =====
    public boolean deleteById(int id) {
        String sql = "DELETE FROM users WHERE id = ?";
        try (Connection conn = DriverManager.getConnection(URL, USER, PASS);
             PreparedStatement pstmt = conn.prepareStatement(sql)) {
            pstmt.setInt(1, id);                     // 绑定主键 id
            return pstmt.executeUpdate() > 0;        // 删除行数 > 0 返回 true
        } catch (SQLException e) { e.printStackTrace(); return false; }
    }
}
```

```
// ===== 【模板 4：按条件查单条 SELECT】查到返回对象，查不到返回 null =====
    public User findByUsername(String username) {
        String sql = "SELECT id, username, password, age FROM users WHERE username = ?";
        try (Connection conn = DriverManager.getConnection(URL, USER, PASS);
             PreparedStatement pstmt = conn.prepareStatement(sql)) {
            pstmt.setString(1, username);
            try (ResultSet rs = pstmt.executeQuery()) { // 【第4步】查询必须用 executeQuery()
                if (rs.next()) {                        // 查单条用 if：指针移到第 1 行，有数据就取出
                    User user = new User();             // 创建空对象装数据
                    user.setId(rs.getInt("id"));
                    user.setUsername(rs.getString("username"));
                    user.setPassword(rs.getString("password"));
                    user.setAge(rs.getInt("age"));
                    return user;
                }
            }
        } catch (SQLException e) { e.printStackTrace(); }
        return null;
    }

    // ===== 【模板 5：查全部 / 模糊查询列表 SELECT LIKE】返回 List 集合 =====
    public List<User> searchByName(String keyword) {
        List<User> list = new ArrayList<>();            // 1. 建空列表准备装多条记录
        String sql = "SELECT id, username, password, age FROM users WHERE username LIKE ?";
        try (Connection conn = DriverManager.getConnection(URL, USER, PASS);
             PreparedStatement pstmt = conn.prepareStatement(sql)) {
            pstmt.setString(1, "%" + keyword + "%");    // 【模糊查询关键】前后拼上 %
            try (ResultSet rs = pstmt.executeQuery()) {
                while (rs.next()) {                     // 查多条必须用 while 循环逐行读取！
                    User user = new User();
                    user.setId(rs.getInt("id"));
                    user.setUsername(rs.getString("username"));
                    user.setPassword(rs.getString("password"));
                    user.setAge(rs.getInt("age"));
                    list.add(user);                     // 每行封装好后塞进列表
                }
            }
        } catch (SQLException e) { e.printStackTrace(); }
        return list;
    }

    // ===== 【模板 6：JDBC 事务处理（银行转账 / 扣库存 + 写订单生活题高频！）】 =====
    public boolean transfer(int fromId, int toId, double money) {
        String sqlSub = "UPDATE account SET balance = balance - ? WHERE id = ? AND balance >= ?";
        String sqlAdd = "UPDATE account SET balance = balance + ? WHERE id = ?";
        Connection conn = null;                         // 放 try 外面方便 catch 中回滚事务
        try {
            conn = DriverManager.getConnection(URL, USER, PASS);
            conn.setAutoCommit(false);                  // 【事务核心1】关闭自动提交 → 开启手动事务！
            try (PreparedStatement ps1 = conn.prepareStatement(sqlSub)) { // 步骤 A：扣款
                ps1.setDouble(1, money); ps1.setInt(2, fromId); ps1.setDouble(3, money);
                if (ps1.executeUpdate() == 0) throw new SQLException("余额不足或转出账户不存在！");
            }
            try (PreparedStatement ps2 = conn.prepareStatement(sqlAdd)) { // 步骤 B：收款
                ps2.setDouble(1, money); ps2.setInt(2, toId);
                if (ps2.executeUpdate() == 0) throw new SQLException("收款账户不存在！");
            }
            conn.commit();                              // 【事务核心2】全部成功 → 提交事务！
            return true;
        } catch (SQLException e) {
            e.printStackTrace();
            if (conn != null) { try { conn.rollback(); } catch (SQLException ex) { ex.printStackTrace(); } } // 【核心3】失败全部回滚！
            return false;
        } finally {
            if (conn != null) { try { conn.close(); } catch (SQLException e) { e.printStackTrace(); } }       // 释放连接
        }
    }
```

## 4.4 【完整生活应用实战 1】JDBC 校园图书管理系统（整套手写示范）

模拟考题： 数据库 library_db 有图书表 t_book(id INT 主键自增, title VARCHAR, author VARCHAR, price DOUBLE, stock INT) 。请用 JDBC 编写：① 实体类 Book ；② 新增图书；③ 按书名模糊查询；④ 借书（库存减 1 且库存须 > 0）；⑤ main 测试。

```
public class Book {
    private int id; private String title; private String author; private double price; private int stock;
    public Book() {}
    public Book(String title, String author, double price, int stock) {
        this.title = title; this.author = author; this.price = price; this.stock = stock;
    }
    public int getId() { return id; }               public void setId(int id) { this.id = id; }
    public String getTitle() { return title; }      public void setTitle(String title) { this.title = title; }
    public String getAuthor() { return author; }    public void setAuthor(String author) { this.author = author; }
    public double getPrice() { return price; }      public void setPrice(double price) { this.price = price; }
    public int getStock() { return stock; }         public void setStock(int stock) { this.stock = stock; }
}

import java.sql.*;
import java.util.*;

public class BookDao {
    private static final String URL = "jdbc:mysql://localhost:3306/library_db?useSSL=false&serverTimezone=UTC";
    private static final String USER = "root";
    private static final String PASS = "123456";
    static {
        try { Class.forName("com.mysql.cj.jdbc.Driver"); }
        catch (ClassNotFoundException e) { throw new RuntimeException(e); }
    }

    // 1. 添加新图书
    public boolean addBook(Book book) {
        String sql = "INSERT INTO t_book(title, author, price, stock) VALUES(?, ?, ?, ?)";
        try (Connection conn = DriverManager.getConnection(URL, USER, PASS);
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, book.getTitle());  ps.setString(2, book.getAuthor());
            ps.setDouble(3, book.getPrice());  ps.setInt(4, book.getStock());
            return ps.executeUpdate() > 0;
        } catch (SQLException e) { e.printStackTrace(); return false; }
    }

    // 2. 按书名关键词模糊查询
    public List<Book> findByTitle(String keyword) {
        List<Book> result = new ArrayList<>();
        String sql = "SELECT id, title, author, price, stock FROM t_book WHERE title LIKE ?";
        try (Connection conn = DriverManager.getConnection(URL, USER, PASS);
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, "%" + keyword + "%");
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    Book b = new Book();
                    b.setId(rs.getInt("id")); b.setTitle(rs.getString("title"));
                    b.setAuthor(rs.getString("author")); b.setPrice(rs.getDouble("price"));
                    b.setStock(rs.getInt("stock"));
                    result.add(b);
                }
            }
        } catch (SQLException e) { e.printStackTrace(); }
        return result;
    }

    // 3. 借书（库存减 1，WHERE stock > 0 防止库存变负数）
    public boolean borrowBook(int bookId) {
        String sql = "UPDATE t_book SET stock = stock - 1 WHERE id = ? AND stock > 0";
        try (Connection conn = DriverManager.getConnection(URL, USER, PASS);
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setInt(1, bookId);
            return ps.executeUpdate() > 0;
        } catch (SQLException e) { e.printStackTrace(); return false; }
    }

    public static void main(String[] args) {
        BookDao dao = new BookDao();
        dao.addBook(new Book("Java企业级开发", "古平", 59.8, 10));
        for (Book b : dao.findByTitle("Java")) {
            System.out.println(b.getId() + " | " + b.getTitle() + " | 库存:" + b.getStock());
        }
        System.out.println(dao.borrowBook(1) ? "借书成功！" : "库存不足，借书失败！");
    }
}
```

## 4.5 【完整生活应用实战 2】JDBC 校园一卡通消费与充值系统（含统计与事务）

模拟考题： 数据库 campus_db 有校园卡表 t_card(card_no VARCHAR 主键, student_name VARCHAR, balance DOUBLE) 和消费流水表 t_log(id INT 主键自增, card_no VARCHAR, amount DOUBLE, shop_name VARCHAR) 。请用 JDBC 实现：① 查询余额；② 食堂刷卡消费（ 事务保证 ：余额扣款 + 插入消费记录同时成功或同时回滚）；③ 统计某卡号累计消费总额。

```
import java.sql.*;

public class CampusCardDao {
    private static final String URL = "jdbc:mysql://localhost:3306/campus_db?useSSL=false&serverTimezone=UTC";
    private static final String USER = "root";
    private static final String PASS = "123456";
    static {
        try { Class.forName("com.mysql.cj.jdbc.Driver"); }
        catch (ClassNotFoundException e) { throw new RuntimeException(e); }
    }

    // 1. 查询校园卡当前余额（查不到返回 -1）
    public double queryBalance(String cardNo) {
        String sql = "SELECT balance FROM t_card WHERE card_no = ?";
        try (Connection conn = DriverManager.getConnection(URL, USER, PASS);
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, cardNo);
            try (ResultSet rs = ps.executeQuery()) {
                if (rs.next()) return rs.getDouble("balance"); // 直接按列名取 double 值
            }
        } catch (SQLException e) { e.printStackTrace(); }
        return -1;
    }

    // 2. 食堂刷卡消费（事务：扣余额 + 记流水，一步失败全回滚！）
    public boolean pay(String cardNo, double amount, String shopName) {
        String deductSql = "UPDATE t_card SET balance = balance - ? WHERE card_no = ? AND balance >= ?";
        String logSql    = "INSERT INTO t_log(card_no, amount, shop_name) VALUES(?, ?, ?)";
        Connection conn = null;
        try {
            conn = DriverManager.getConnection(URL, USER, PASS);
            conn.setAutoCommit(false);                  // 开启事务
            try (PreparedStatement ps1 = conn.prepareStatement(deductSql)) {
                ps1.setDouble(1, amount); ps1.setString(2, cardNo); ps1.setDouble(3, amount);
                if (ps1.executeUpdate() == 0) throw new SQLException("卡号不存在或余额不足！");
            }
            try (PreparedStatement ps2 = conn.prepareStatement(logSql)) {
                ps2.setString(1, cardNo); ps2.setDouble(2, amount); ps2.setString(3, shopName);
                ps2.executeUpdate();
            }
            conn.commit();                              // 两步成功 → 提交事务
            return true;
        } catch (SQLException e) {
            e.printStackTrace();
            if (conn != null) { try { conn.rollback(); } catch (SQLException ex) { ex.printStackTrace(); } }
            return false;
        } finally {
            if (conn != null) { try { conn.close(); } catch (SQLException e) { e.printStackTrace(); } }
        }
    }

    // 3. 统计某卡号累计消费总额（聚合查询 SUM 示范）
    public double getTotalSpent(String cardNo) {
        String sql = "SELECT SUM(amount) AS total FROM t_log WHERE card_no = ?";
        try (Connection conn = DriverManager.getConnection(URL, USER, PASS);
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, cardNo);
            try (ResultSet rs = ps.executeQuery()) {
                if (rs.next()) return rs.getDouble("total"); // 用别名 "total" 取聚合结果
            }
        } catch (SQLException e) { e.printStackTrace(); }
        return 0.0;
    }
}
```

## 第五部分：Spring Boot 入门/核心/数据访问/JWT 全家桶（新 PPT + Web7 全收录）

本次测验明确说明： Spring Boot 为手写编程题，数据库访问可任选 JDBC、MyBatis 或 JPA 之一实现！ 本部分 100% 无遗漏整合老师最新发布的《Spring Boot 入门》《Spring Boot 核心》《Spring Boot + JWT 登录认证》以及 Web7 全部 87 页课件 ，并配齐三选一零基础逐行注释生活实战范例。

## 5.1 Spring Boot 入门与核心原理（新 PPT 完整原话！）

### 5.1.1 Spring Boot 的 6 大主要特性（新 PPT 原话，必背！）

- 约定优于配置（COC）： 框架预设一套默认行为，开发者遵循约定即可直接使用，只有业务偏离默认约定时才显式配置。例：Controller 返回 "index" 默认去 src/main/resources/templates/index.html 找；静态资源默认放 static/ 目录（只有想改放 my-assets 时才需手动配置）。
- 独立运行的 Spring 应用： 可以以 JAR 包 形式独立运行（用 java -jar 命令或主类 main 方法启动）。
- 内嵌 Web 容器： 内嵌 Servlet 容器（默认 Tomcat ，可选 Jetty 等）， 无须以 WAR 包形式部署到外部容器 。
- 提供 Starter 简化 Maven 配置： 提供一系列 starter pom （如 spring-boot-starter-web ），一键引入全套兼容依赖，开箱即用。
- 自动配置 Spring： 根据项目依赖自动配置 Spring（告别传统手动写 web.xml 、 springmvc-servlet.xml 和版本冲突）。
- 提供准生产的应用监控： 集成 Actuator 模块，开箱即用提供健康检查、性能指标、请求追踪等监控端点。

### 5.1.2 启动类、@SpringBootApplication、全局配置与 3 种参数读取方式

- @SpringBootApplication 3 大组合注解： ① @SpringBootConfiguration （ @Configuration 派生注解，标明根配置类）；② @EnableAutoConfiguration （自动配置总开关）；③ @ComponentScan （扫描 启动类所在包及其子包 的组件；最佳实践把启动类放根包，Controller 必须位于其同包或子包下！可用 @SpringBootApplication(exclude = {DataSourceAutoConfiguration.class}) 禁止某项自动配置）。
- 全局配置文件（ src/main/resources/application.properties 或 application.yml ）： 默认访问根路径 http://localhost:8080/ ；修改端口： server.port=8888 ；修改上下文路径： server.servlet.context-path=/XXX （访问变为 http://localhost:8080/XXX/接口 ）。
- 读取应用参数配置的 3 种方式（新 PPT《Spring Boot 核心》第 2 节，必掌握！）： 方式 1 · Environment 类： 读取运行时环境变量（配置文件、命令行、JVM、系统变量）： @Autowired private Environment env; env.getProperty("test.msg"); 方式 2 · @Value 注解： 单个属性直接注入字段： @Value("\${test.msg}") private String msg; 方式 3 · @ConfigurationProperties （最推荐批量读取！）： 把相同前缀的一组属性自动绑定到 Java Bean（支持普通字段、 List 、 Map ，需 spring-boot-configuration-processor + Lombok）：

```
// 【1. 批量读取配置文件：obj.sname=chenheng / obj.hobby[0]=running / obj.city.cname=dalian】
@Component
@ConfigurationProperties(prefix = "obj")  // 自动绑定前缀为 "obj" 的所有配置项
@Data
public class StudentProperties {
    private String sname;
    private int sage;
    private List<String> hobby;           // 自动映射 obj.hobby[0], obj.hobby[1]
    private Map<String, String> city;     // 自动映射 obj.city.cid, obj.city.cname
}
// 控制器中直接 @Autowired StudentProperties studentProperties; 即可使用！

// 【2. 日志配置（默认接口 SLF4J + Lombok @Slf4j 自动生成 log 对象）】
@Slf4j
@RestController
public class DemoController {
    @GetMapping("/test")
    public String test() {
        log.debug("调试信息，参数ID: {}", 1001); // {} 为占位符；4大级别由低到高：DEBUG < INFO < WARN < ERROR
        log.info("请求处理完成！");              // 设定某级别后，等于或高于该级别的日志才会打印，低于的被忽略
        return "Hello, Log!";
    }
}
// application.yml 日志配置：logging.level.root: INFO | logging.level.com.example: WARN | logging.file.name: ./logs/my-app.log
```

### 5.1.3 Spring Boot 自动配置原理 5 大环节（新 PPT 6.4 节超级必考！）

HTTP 常用状态码速查： 200 OK （成功）、 201 Created （POST 新增成功）、 204 No Content （DELETE 成功无内容）、 302 Found （重定向）、 400 Bad Request （参数错）、 401 Unauthorized （未登录/Token无效）、 403 Forbidden （无权限）、 404 Not Found （找不到）、 405 Method Not Allowed （方法错）、 500 Internal Server Error （服务器代码异常）。

```
@SpringBootApplication                         // 组合注解：@SpringBootConfiguration + @EnableAutoConfiguration + @ComponentScan
// @MapperScan("com.example.demo.mapper")      // 选用 MyBatis 且接口未逐个加 @Mapper 时加此行
// @EnableCaching                              // 使用 Redis @Cacheable 注解缓存时加此行
public class DemoApplication {
    public static void main(String[] args) {
        SpringApplication.run(DemoApplication.class, args); // 启动内嵌 Tomcat 与 Spring 容器
    }
}
```

## 5.2 【方案一 · 零基础最推荐】Spring Boot + Spring Data JPA

### 5.2.1 JpaRepository<T, ID> 全部内置方法速查表（Web7 Slides 4–5 无遗漏！）

| 内置方法签名 | 功能说明（继承后免费直接调用！） |
| --- | --- |
| save(T entity) | 保存或更新实体 （ID 为 null 执行 INSERT 新增；ID 有值执行 UPDATE 更新）。 |
| saveAll(Iterable<S> entities) | 批量保存多个实体。 |
| findById(ID id) | 按主键查单个实体，返回 Optional<T> （防空指针；用 .orElse(null) 取值）。 |
| findAll() / findAllById(ids) | 查询全表记录返回 List<T> / 按多个 ID 批量查询。 |
| deleteById(ID id) / delete(T entity) | 按主键 ID 删除 / 删除指定实体对象。 |
| count() / existsById(ID id) | 统计总记录数 / 判断某主键记录是否存在。 |
| flush() / saveAndFlush(S entity) | 强制将待处理更改同步刷新到数据库 / 保存并立即刷新。 |
| saveAllAndFlush(Iterable<S>) | 批量保存并立即刷新（防批量导入 OOM 或立即获取自增主键）。 |
| deleteInBatch / deleteAllInBatch(...) | 批量删除给定实体或全表（生成 单条 SQL ，效率更高）。 |
| getOne(ID id) | 获取实体的 懒加载引用（代理对象） ，不立即发 SQL，访问属性时才触发查询。 |
| findAll(Sort sort) | 按指定 Sort 规则排序查询所有实体。 |
| findAll(Pageable pageable) | 分页查询 ，返回 Page<T> （含当前页数据、总页数、总记录数等）。 |
| findOne/findAll/count/exists(Example) | 按 Example<S> 条件模板动态查询单条/多条（可配 Sort）/计数/判存在。 |

### 5.2.2 实体类注解、方法名派生查询、@Query/@Modifying 与多表关联

- 实体类 5 大核心注解（Web7 Slides 8–9）： @Entity （标记实体类）、 @Table(name="t_book") （指定表名）、 @Id （主键）+ @GeneratedValue(strategy = GenerationType.IDENTITY) （主键自增）、 @Column(name="book_name", nullable=false) （列名/非空/长度）、 @Transient （ 该字段不映射到数据库表 ）。
- 方法名派生查询公式（Web7 Slides 12–13）： <动词前缀> + By + <属性名> + <操作符> + [And/Or] + <属性名> + <操作符> + [OrderBy] + <排序规则> 示例： findByName(String name) （精确查）； findByNameLike(String n) / findByNameContaining(String kw) （模糊查）； findByNameAndAge(String n, Integer a) （多条件）； findTop10ByNameLike(String n) （ Top / First 限条数）。
- @Query （JPQL）与 @Modifying （Web7 Slides 17–18）： JPQL （Java Persistence Query Language）是面向对象查询语言， 核心区别是操作 Java 实体类名和属性名，而非数据库表名和列名 （若写原生 SQL 需加 nativeQuery = true ）。 更新/删除 JPQL 必须同时加 @Modifying 和 @Transactional ，否则执行报错！ @Query("SELECT s FROM Student s WHERE s.clazz.className = :className") List<Student> findStudentsByClassName(@Param("className") String className); @Modifying @Transactional // 【必考！】更新/删除 @Query 必须同时加 @Modifying 和 @Transactional @Query("UPDATE Student s SET s.age = :age WHERE s.id = :id") int updateStudentAge(@Param("id") Long id, @Param("age") Integer age);
- 多表关联查询 3 步（Web7 Slides 14–16）： ① 多的一方（关系维护方，表里有外键，如 Student）： @ManyToOne(fetch = FetchType.LAZY) + @JoinColumn(name = "class_id") ； ② 一的一方（被维护方，表里无外键，如 Clazz）： @OneToMany(mappedBy = "clazz", cascade = CascadeType.ALL) ； ③ cascade = CascadeType.ALL 表示级联保存/删除； fetch = FetchType.LAZY 表示 懒加载 （查主对象时不立刻查子对象，访问子属性时才发 SQL）。

```
@Entity @Table(name = "student_table") @Data @NoArgsConstructor @AllArgsConstructor
public class Student { // 【多的一方 / 关系维护方】表里有外键 class_id
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String name;
    private Integer age;
    @ManyToOne(fetch = FetchType.LAZY)    // 多对一 + 懒加载
    @JoinColumn(name = "class_id")        // 指定 student_table 的 class_id 作为外键关联 class_table 主键
    private Clazz clazz;
}

@Entity @Table(name = "class_table") @Data @NoArgsConstructor @AllArgsConstructor
public class Clazz {   // 【一的一方 / 被维护方】表里无外键
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String className;
    @OneToMany(mappedBy = "clazz", cascade = CascadeType.ALL) // mappedBy 填 Student 中的属性名 "clazz"
    private List<Student> students = new ArrayList<>();
    public void addStudent(Student student) { // 双向绑定辅助方法：让班级和学生互相指向
        this.students.add(student);
        student.setClazz(this);
    }
}

@Service
public class SchoolService {
    @Autowired private ClazzRepository clazzRepository;
    @Transactional
    public void createClassWithStudents() {
        Clazz clazz = new Clazz(); clazz.setClassName("高三(1)班");
        Student s1 = new Student(); s1.setName("张三"); s1.setAge(18);
        clazz.addStudent(s1);             // 绑定关系
        clazzRepository.save(clazz);      // 因为配置了 cascade = CascadeType.ALL，保存班级会自动级联保存学生！
    }
    public Clazz getClassWithStudents(Long id) {
        return clazzRepository.findById(id).orElse(null);
    }
}
```

### 5.2.3 【完整生活应用实战 · JPA 版】校园二手商品交易管理系统（零基础考场满分范例！）

模拟生活考题： 请基于 Spring Boot + Spring Data JPA 开发“校园二手商品交易管理系统”后端。表 t_product(id, product_name, category, price, stock, status) 。要求实现：① 发布商品；② 查全部商品；③ 按 ID 查详情；④ 按名称模糊搜索；⑤ 修改商品信息；⑥ 删除商品。

```
spring.datasource.driver-class-name=com.mysql.cj.jdbc.Driver
spring.datasource.url=jdbc:mysql://localhost:3306/campus_shop?characterEncoding=utf8&serverTimezone=UTC
spring.datasource.username=root
spring.datasource.password=123456
spring.jpa.hibernate.ddl-auto=update
spring.jpa.show-sql=true
```

```
package com.example.shop.entity;
import lombok.Data;
import javax.persistence.*; // Spring Boot 3.x 可写 jakarta.persistence.*

@Data                     // Lombok 注解：自动生成所有 getter/setter/toString，考场省抄 40 行！
@Entity                   // 声明为 JPA 数据库实体
@Table(name = "t_product")// 指定对应数据库表名
public class Product {
    @Id                                                  // 主键字段
    @GeneratedValue(strategy = GenerationType.IDENTITY)  // 主键自增
    private Long id;                                     // 商品编号

    @Column(name = "product_name", nullable = false)     // 指定列名且非空
    private String name;                                 // 商品名称
    private String category;                             // 商品分类
    private Double price;                                // 价格
    private Integer stock;                               // 库存数量
    private String status;                               // 状态（"在售"/"已售出"）

    @Transient                                           // 临时字段，不存入数据库
    private String tempNote;
}
```

```
package com.example.shop.repository;
import com.example.shop.entity.Product;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

// 继承 JpaRepository<实体类, 主键类型> 自动获得 save / findAll / findById / deleteById！
public interface ProductRepository extends JpaRepository<Product, Long> {
    List<Product> findByNameContaining(String keyword); // 自动派生模糊查询 SQL
    List<Product> findByCategory(String category);      // 自动派生按分类查询 SQL
}
```

```
package com.example.shop.service;
import com.example.shop.entity.Product;
import com.example.shop.repository.ProductRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;

@Service // 业务层 Bean，交给 Spring 容器管理
public class ProductService {
    @Autowired // 自动注入持久层接口，无需 new
    private ProductRepository productRepository;

    @Transactional // 写入类操作加声明式事务
    public Product createProduct(Product product) {
        if (product.getStatus() == null) product.setStatus("在售"); // 默认业务规则
        return productRepository.save(product);                     // ID 为 null → 执行 INSERT
    }
    public List<Product> getAllProducts() { return productRepository.findAll(); }
    public Product getProductById(Long id) { return productRepository.findById(id).orElse(null); }
    public List<Product> searchByName(String keyword) { return productRepository.findByNameContaining(keyword); }

    @Transactional
    public Product updateProduct(Long id, Product newProduct) {
        Product old = productRepository.findById(id).orElse(null);
        if (old == null) return null;
        old.setName(newProduct.getName());     old.setCategory(newProduct.getCategory());
        old.setPrice(newProduct.getPrice());   old.setStock(newProduct.getStock());
        old.setStatus(newProduct.getStatus());
        return productRepository.save(old);                         // ID 不为 null → 执行 UPDATE
    }
    @Transactional
    public void deleteProduct(Long id) { productRepository.deleteById(id); }
}
```

```
package com.example.shop.controller;
import com.example.shop.entity.Product;
import com.example.shop.service.ProductService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController                      // = @Controller + @ResponseBody（全类自动返回 JSON）
@RequestMapping("/api/products")     // 公共父路径
public class ProductController {
    @Autowired private ProductService productService;

    @PostMapping // 1. 发布商品：POST /api/products（Body 传 JSON）
    public ResponseEntity<Product> create(@RequestBody Product product) {
        return ResponseEntity.status(HttpStatus.CREATED).body(productService.createProduct(product)); // 201
    }
    @GetMapping  // 2. 查全部商品：GET /api/products
    public ResponseEntity<List<Product>> getAll() {
        return ResponseEntity.ok(productService.getAllProducts()); // 200
    }
    @GetMapping("/{id}") // 3. 按 ID 查详情：GET /api/products/1
    public ResponseEntity<Product> getById(@PathVariable Long id) {
        Product p = productService.getProductById(id);
        return (p == null) ? ResponseEntity.notFound().build() : ResponseEntity.ok(p); // 404 或 200
    }
    @GetMapping("/search") // 4. 按名称模糊搜索：GET /api/products/search?keyword=高数
    public ResponseEntity<List<Product>> search(@RequestParam String keyword) {
        return ResponseEntity.ok(productService.searchByName(keyword));
    }
    @PutMapping("/{id}") // 5. 修改商品：PUT /api/products/1（Body 传新 JSON）
    public ResponseEntity<Product> update(@PathVariable Long id, @RequestBody Product product) {
        Product updated = productService.updateProduct(id, product);
        return (updated == null) ? ResponseEntity.notFound().build() : ResponseEntity.ok(updated);
    }
    @DeleteMapping("/{id}") // 6. 下架删除商品：DELETE /api/products/1
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        productService.deleteProduct(id);
        return ResponseEntity.noContent().build(); // 204 No Content
    }
}
```

## 5.3 【方案二】Spring Boot + MyBatis（Web7 第2章全收录 + 教材对比表）

| 对比维度 | Spring Data JPA（全自动 ORM） | MyBatis（半自动 SQL 映射） |
| --- | --- | --- |
| SQL 编写 | 单表 CRUD 零 SQL ，按方法名自动生成。 | 需手动在注解或 XML 中编写原生 SQL。 |
| SQL 可控与调优 | 较弱（Hibernate 自动生成 SQL，复杂报表调优难）。 | 极强 ，完全掌控原生 SQL，易优化索引和复杂多表查询。 |
| 数据库移植性 | 极好（JPQL 面向对象，换数据库几乎不改代码）。 | 一般（原生 SQL 可能含特定数据库方言）。 |
| 考场手写推荐度 | ★★★★★ 首选！ 代码量极少，最不易写错。 | ★★★★ 备选！ 适合题目明确考动态 SQL 或自定义 SQL 时用。 |

### 5.3.1 MyBatis 整合 7 步、XML 3 条规则与 #{} vs \${}

- 整合 7 步（Web7 Slides 21–29）： ① 引入 mybatis-spring-boot-starter 、 mysql-connector-j 、 lombok 、 spring-boot-starter-web → ② 配置 application.yml （数据源 + mapper-locations: classpath:mapper/*.xml + 驼峰映射 map-underscore-to-camel-case: true ）→ ③ 建 POJO（ @Data ）→ ④ 定义 Mapper 接口（加 @Mapper 或在启动类加 @MapperScan(basePackages={"..."}) ，二者选一即可）→ ⑤ 绑定 SQL（注解或 XML）→ ⑥ 写 Service 与 RestController → ⑦ 启动运行。
- XML 映射文件 3 条严格对应规则（Web7 Slide 30）： ① <mapper namespace="..."> 必须等于 Mapper 接口的 全限定类名 ；② SQL 标签的 id 必须等于 Mapper 接口的 方法名 ；③ <select> 的 resultType 与 resultMap 不能同时使用 。
- #{} 与 \${} 的区别（高频考点！）： #{} 是 预编译参数占位符 （底层生成 ? 走 PreparedStatement ，自动加引号、 能防止 SQL 注入 ，99% 场景必须用它）； \${} 是 纯字符串直接拼接 （有 SQL 注入风险，仅用于动态表名或 ORDER BY 排序列名）。

### 5.3.2 传参 4 方式、返回映射 5 方式（含一对多/多对一完整 XML）与动态 SQL 6 标签

| 维度 | 方式 / 标签 | 核心用法（Web7 Slides 33–49） |
| --- | --- | --- |
| 传入参数 （4 种） | 1. 单个基本类型 | User findById(Long id); → #{id} 名字可任意写。 |
| 2. 多参数 @Param | find(@Param("userName") String n, @Param("userAge") Integer a) → 对应 #{userName} 。 |  |
| 3. 实体类对象 | findUsers(User query) → XML 直接写实体属性名 #{userName} 。 |  |
| 4. Map 参数 | findUsers(Map<String, Object> params) → 对应 Map 的 key。 |  |
| 返回映射 （5 种） | 1. resultType 自动映射 | 列名与属性名一致；不一致时可用 SQL 别名（ user_name AS userName ）或开启驼峰转换。 |
| 2. <resultMap> 手动映射 | <id property="id" column="id"/> 映主键， <result property="uName" column="user_name"/> 映普通列。 |  |
| 3. resultType="map" | 用于统计查询等无实体场景（ SELECT COUNT(*) AS total FROM user ）。 |  |
| 4. <association> 多对一 | 返回嵌套单个对象（如查订单带出下单用户）： <association property="user" javaType="User"> 。 |  |
| 5. <collection> 一对多 | 返回嵌套集合（如查用户带出全部订单）： <collection property="orders" ofType="Order"> 。 |  |
| 动态 SQL （6 大标签） | <if> 、 <choose> 、 <where> 、 <set> 、 <foreach> 、 <trim> | <where> 自动加 WHERE 并去除首个多余 AND/OR； <set> 自动生成 SET 并去尾逗号； <foreach> 遍历集合做 IN(...) 批量删除或 VALUES (...),(...) 批量插入。 |

```
<!-- 【1. 多对一 association】查订单顺便组装 Order.user 属性 -->
<resultMap id="orderWithUser" type="Order">
    <id property="id" column="order_id"/> <result property="amount" column="amount"/>
    <association property="user" javaType="User">
        <id property="id" column="user_id"/> <result property="userName" column="user_name"/>
    </association>
</resultMap>
<select id="findOrderWithUser" resultMap="orderWithUser">
    SELECT o.id AS order_id, o.amount, u.id AS user_id, u.user_name
    FROM orders o LEFT JOIN user u ON o.user_id = u.id WHERE o.id = #{orderId}
</select>

<!-- 【2. 一对多 collection】查用户顺便组装 User.orders 集合 -->
<resultMap id="userWithOrders" type="User">
    <id property="id" column="user_id"/> <result property="userName" column="user_name"/>
    <collection property="orders" ofType="Order">
        <id property="id" column="order_id"/> <result property="amount" column="amount"/>
    </collection>
</resultMap>
<select id="findUserWithOrders" resultMap="userWithOrders">
    SELECT u.id AS user_id, u.user_name, o.id AS order_id, o.amount
    FROM user u LEFT JOIN orders o ON u.id = o.user_id WHERE u.id = #{userId}
</select>

<!-- 【3. 动态 SQL 批量插入 & 批量删除】 -->
<insert id="batchInsertUsers">
    INSERT INTO user (user_name, password, email) VALUES
    <foreach collection="list" item="u" separator=",">(#{u.userName}, #{u.password}, #{u.email})</foreach>
</insert>
<delete id="batchDeleteUsers">
    DELETE FROM user WHERE id IN
    <foreach collection="ids" item="id" open="(" separator="," close=")">#{id}</foreach>
</delete>
```

Web7 MyBatis 进阶 3 项完整代码要点（Slides 50–53）： • 分页插件 PageHelper： 引入 pagehelper-spring-boot-starter → Service 中写： PageHelper.startPage(pageNum, pageSize); List<User> users = userMapper.getAllUsers(); return new PageInfo<>(users).getList(); 。 • 多数据源读写分离： 引入 dynamic-datasource-spring-boot-starter ，在 application.yml 配置 spring.datasource.dynamic.primary: master 及 master / slave 连接，在 Service 类标 @DS("master") 、读方法标 @DS("slave") 切换。 • MyBatis-Plus： MyBatis 增强框架（只增强不改变，不可脱离 MyBatis），接口写 public interface UserMapper extends BaseMapper<User> {} 即获通用单表 CRUD，配 QueryWrapper / LambdaQueryWrapper 动态拼条件、代码生成器、物理分页插件。

### 5.3.3 【完整生活应用实战 · MyBatis 版】学生成绩管理系统（注解版 + XML 动态查询）

```
# 【application.yml】
spring:
  datasource:
    url: jdbc:mysql://localhost:3306/school_db?useSSL=false&serverTimezone=UTC
    username: root
    password: 123456
    driver-class-name: com.mysql.cj.jdbc.Driver
mybatis:
  mapper-locations: classpath:mapper/*.xml       # XML 映射文件位置
  configuration:
    map-underscore-to-camel-case: true           # 开启下划线转驼峰映射

// 【Score.java 实体类】
@Data
public class Score {
    private Long id;            // 主键
    private String studentName; // 对应表列 student_name
    private String courseName;  // 对应表列 course_name
    private Double score;       // 成绩分数
}

// 【ScoreMapper.java 注解版接口（考场手写最快！）】
@Mapper
public interface ScoreMapper {
    @Insert("INSERT INTO t_score(student_name, course_name, score) VALUES(#{studentName}, #{courseName}, #{score})")
    @Options(useGeneratedKeys = true, keyProperty = "id") // 回填自增主键到 score.id
    int insert(Score score);

    @Select("SELECT * FROM t_score WHERE id = #{id}")
    Score selectById(Long id);

    @Select("SELECT * FROM t_score")
    List<Score> selectAll();

    @Update("UPDATE t_score SET score = #{score} WHERE id = #{id}")
    int updateScore(@Param("id") Long id, @Param("score") Double score);

    @Delete("DELETE FROM t_score WHERE id = #{id}")
    int deleteById(Long id);

    List<Score> searchScores(Score query); // 动态多条件查询（SQL 写在下方 XML）
}

<!-- 【ScoreMapper.xml 动态多条件查询】 -->
<?xml version="1.0" encoding="UTF-8" ?>
<!DOCTYPE mapper PUBLIC "-//mybatis.org//DTD Mapper 3.0//EN" "http://mybatis.org/dtd/mybatis-3-mapper.dtd">
<mapper namespace="com.example.school.mapper.ScoreMapper">
    <select id="searchScores" resultType="com.example.school.entity.Score">
        SELECT * FROM t_score
        <where>
            <if test="studentName != null and studentName != ''"> AND student_name = #{studentName} </if>
            <if test="courseName != null and courseName != ''">   AND course_name = #{courseName}   </if>
        </where>
    </select>
</mapper>
```

配套 Service & Controller： 与 5.2.3 节 JPA 版完全一致 ！把 ProductRepository 换成 @Autowired private ScoreMapper scoreMapper; ，方法内对应调用 scoreMapper.insert/selectAll/selectById/updateScore/deleteById 即可。

## 5.4 【方案三】Spring Boot + 原生 JDBC 极简融合模板

```
@Repository // 把第四部分 4.4 节的 BookDao 加上 @Repository，立刻变成 Spring Boot 数据访问层！
public class BookJdbcDao { /* 内部直接写第四部分 4.4 节的 addBook / findByTitle / borrowBook */ }

@RestController
@RequestMapping("/api/books")
public class BookController {
    @Autowired private BookJdbcDao bookJdbcDao;
    @PostMapping
    public ResponseEntity<String> add(@RequestBody Book book) {
        return bookJdbcDao.addBook(book) ? ResponseEntity.ok("添加成功") : ResponseEntity.badRequest().body("失败");
    }
    @GetMapping("/search")
    public List<Book> search(@RequestParam String keyword) { return bookJdbcDao.findByTitle(keyword); }
}
```

## 5.5 RESTful API 架构规范与 Postman 测试（Web7 第3章全收录）

- ResponseEntity 一句话总结（Web7 Slide 62）： 直接返回对象 = 只能返回 200 + 数据； ResponseEntity = 状态码 + 响应头 + 响应体，三样都能控制 。
- Postman 7 种测试请求（Web7 Slides 64–70）： 列表 GET /api/students ；单对象 GET /api/students/1 ；分页 GET /api/students?page=0&size=2 （ REST 规定：次要查询、过滤、分页、排序条件须放 URL 的 Query String 即 ? 后！ ）；排序 GET /api/students?sort=sno,desc ；保存 POST /api/students + JSON；更新 PUT /api/students/4 + JSON；删除 DELETE /api/students/4 。

## 5.6 Spring Boot 整合 Redis 与注解缓存（Web7 第4章完整代码全收录）

- Docker 常用命令（Web7 Slides 74–76）： 启动： docker run -d --name my-redis -p 6379:6379 -v /data/redis:/data redis:7.2 redis-server --appendonly yes ；进客户端： docker exec -it redis-server redis-cli ；查/启/停/删： docker ps -a / docker start / docker stop / docker rm 。
- RedisTemplate 5 大数据类型 API： opsForValue() （String）、 opsForHash() （Hash）、 opsForList() （List）、 opsForSet() （Set）、 opsForZSet() （Sorted Set）。
- RedisTemplate vs StringRedisTemplate （Web7 Slide 84）： 默认 RedisTemplate 用 JdkSerializationRedisSerializer 存入会乱码（ \xac\xed... ）； StringRedisTemplate 继承自 RedisTemplate<String, String> ，默认用 StringRedisSerializer 存 UTF-8 明文，跨语言兼容性高，适合 Token、验证码、计数器、JSON 串。

```
// 【1. RedisConfig：Key 用 String 序列化，Value 用 JSON 序列化，彻底解决乱码！】
@Configuration
public class RedisConfig {
    @Bean // 方法名必须为 redisTemplate 才能自动覆盖默认配置
    public RedisTemplate<String, Object> redisTemplate(RedisConnectionFactory factory) {
        RedisTemplate<String, Object> template = new RedisTemplate<>();
        template.setConnectionFactory(factory);
        StringRedisSerializer strSer = new StringRedisSerializer();
        GenericJackson2JsonRedisSerializer jsonSer = new GenericJackson2JsonRedisSerializer();
        template.setKeySerializer(strSer);     template.setHashKeySerializer(strSer);
        template.setValueSerializer(jsonSer);  template.setHashValueSerializer(jsonSer);
        template.afterPropertiesSet();
        return template;
    }
}

// 【2. RedisTemplate 操作 Hash 增删改查示例（Web7 Slides 82–83）】
// 存：redisTemplate.opsForHash().putAll("user:hash:" + id, map);
// 查：Map<Object, Object> entries = redisTemplate.opsForHash().entries("user:hash:" + id);
// 改：redisTemplate.opsForHash().put("user:hash:" + id, "age", age);
// 删：redisTemplate.opsForHash().delete("user:hash:" + id, fieldName);

// 【3. Spring Cache 注解缓存（前提：依赖 spring-boot-starter-cache + 启动类加 @EnableCaching）】
@Service
public class UserCacheService {
    @Autowired private UserMapper userMapper;
    @Cacheable(value = "userCache", key = "#userId", unless = "#result == null") // 读缓存，无则查库；null不缓存
    public User getUserById(Long userId) { return userMapper.selectById(userId); }

    @CachePut(value = "userCache", key = "#user.id")                             // 更新数据库并同步更新缓存
    public User updateUser(User user) { userMapper.updateById(user); return user; }

    @CacheEvict(value = "userCache", key = "#userId")                            // 删除数据库并同步清除缓存
    public void deleteUser(Long userId) { userMapper.deleteById(userId); }
}
```

## 5.7 考场 Spring Boot 编程题 30 秒选型与防丢分检查表

## 5.8 Spring Boot + JWT + Spring Security 登录认证（新 PPT 完整收录！）

### 5.8.1 JWT 三段式结构（Header.Payload.Signature）与 4 步认证流程

| JWT 组成段 | 作用与安全红线（新 PPT 原话，极易出简答！） |
| --- | --- |
| 1. Header（头部） | 声明 Token 类型（ "typ": "JWT" ）和签名算法（ "alg": "HS256" 或 RS256 ），JSON 对象经 Base64 编码 。 |
| 2. Payload（载荷） | 存储标准声明（签发者、签发时间、过期时间）和自定义用户信息（用户 ID、角色等）。 ⚠️ 红线：Payload 仅 Base64 编码不加密，绝不可存放密码等敏感信息！ |
| 3. Signature（签名） | 服务端用 私钥（Secret） 对 Header + Payload 签名， 防篡改 ；收到 Token 后用同密钥验签，不一致则无效。 |

### 5.8.2 Spring Security + JWT 完整 6 步实现架构（新 PPT 核心代码精编）

核心依赖： jjwt-api / jjwt-impl / jjwt-jackson （0.11.5） + spring-boot-starter-security 。 核心 5 大类职责与授权 3 步链路： ① JwtUtil （ generateToken 用 Jwts.builder()...compact() 拼三段生成 Token； validateToken 验签； getUsernameFromToken 解析）；② CustomUserDetailsService （实现 UserDetailsService 的 loadUserByUsername 查用户与权限）；③ JwtAuthenticationFilter （继承 OncePerRequestFilter ，从 Authorization 截 substring(7) 拿 Token → 验签通过后构 UsernamePasswordAuthenticationToken 存入 SecurityContextHolder → chain.doFilter 放行）；④ SecurityConfig （加 @EnableWebSecurity ，注册 BCryptPasswordEncoder 密码编码器与 AuthenticationManager ，配置 SecurityFilterChain ：禁用 CSRF、设为 SessionCreationPolicy.STATELESS 无状态、 /api/login 调 permitAll() 放行、其余 anyRequest().authenticated() 、用 addFilterBefore 把 JWT 过滤器插在 UsernamePasswordAuthenticationFilter 之前）；⑤ AuthController （登录接口两阶段：打包 UsernamePasswordAuthenticationToken 调 authenticationManager.authenticate() 验密 → 调 jwtUtil.generateToken() 签发返回）。

```
// 【1. JwtAuthenticationFilter】每次请求先过这里：提 Token → 验签 → 存入 SecurityContextHolder
@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {
    @Autowired private JwtUtil jwtUtil;
    @Autowired private CustomUserDetailsService userDetailsService;
    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse resp, FilterChain chain)
            throws ServletException, IOException {
        String header = req.getHeader("Authorization");
        String token = (StringUtils.hasText(header) && header.startsWith("Bearer ")) ? header.substring(7) : null;
        if (StringUtils.hasText(token) && SecurityContextHolder.getContext().getAuthentication() == null) {
            if (jwtUtil.validateToken(token)) {
                UserDetails ud = userDetailsService.loadUserByUsername(jwtUtil.getUsernameFromToken(token));
                UsernamePasswordAuthenticationToken auth =
                        new UsernamePasswordAuthenticationToken(ud, null, ud.getAuthorities());
                SecurityContextHolder.getContext().setAuthentication(auth); // 写入安全上下文=标记已登录
            }
        }
        chain.doFilter(req, resp); // 放行继续走后续过滤链与 anyRequest().authenticated() 检查
    }
}

// 【2. SecurityConfig 核心配置】
@Configuration @EnableWebSecurity
public class SecurityConfig {
    @Bean public PasswordEncoder passwordEncoder() { return new BCryptPasswordEncoder(); }
    @Bean public SecurityFilterChain securityFilterChain(HttpSecurity http, JwtAuthenticationFilter jwtFilter) throws Exception {
        return http.csrf(c -> c.disable())
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS)) // 无状态
            .authorizeHttpRequests(a -> a.requestMatchers("/api/login").permitAll().anyRequest().authenticated())
            .addFilterBefore(jwtFilter, UsernamePasswordAuthenticationFilter.class).build();
    }
}

// 【3. AuthController 登录签发】POST /api/login → 验证成功返回 200+token，失败捕获 BadCredentialsException 返回 401
// Authentication auth = authenticationManager.authenticate(new UsernamePasswordAuthenticationToken(username, password));
// String token = jwtUtil.generateToken(username);
```

## 第六部分：微服务架构与 Spring Cloud 核心组件（新 PPT 完整收录！）

本部分 100% 收录老师最新发布的《微服务与 Spring Cloud》全部知识点，涵盖单体 vs 微服务对比、技术栈演进、Spring Cloud 与 Spring Boot 关系及 Nacos、LoadBalancer、Gateway、OpenFeign、Sentinel 5 大核心组件。

## 6.1 单体应用 vs 微服务架构 & Spring Cloud 技术栈

| 架构模式 | 核心特点 | 优点 / 缺点（简答原话） |
| --- | --- | --- |
| 单体应用架构 | 所有功能集成在一个项目中；打包为一个 war （或 jar ）部署。 | 3 大缺点： ① 大项目不易开发、扩展和维护；② 系统性能不便于扩展、成本高、有瓶颈；③ 技术栈受限。 |
| 微服务架构 | 按业务领域拆分成多个独立服务； 每个服务独立部署、独立数据库 ；可用不同技术栈（Java/PHP/Node/Flask）；同步用 RESTful 等轻量协议，异步用 消息队列（RabbitMQ/Kafka） 。 | 核心优点： ① 易于扩展和维护 ；② 故障隔离 （单个服务挂掉不影响全局）。 |

### Spring Cloud 技术栈演进对照表（新 PPT 原图全表！）

| 能力分类 | Netflix 第一代（已停止维护 ❌） | Alibaba 第二代（推荐 ✅）+ Spring 官方体系 |
| --- | --- | --- |
| 服务注册与发现（+配置） | Eureka | Nacos （Alibaba：服务注册与发现 + 配置管理） |
| 服务网关 | Zuul | Gateway （Spring 官方：服务网关） |
| 负载均衡 | Ribbon | LoadBalancer （Spring 官方：客户端负载均衡） |
| 服务调用 | Feign | OpenFeign （Spring 官方：声明式远程调用） |
| 熔断降级 + 限流 | Hystrix | Sentinel （Alibaba：熔断降级 + 限流） |
| 分布式事务 / MQ / 追踪 | — | Seata （分布式事务）、 RocketMQ （消息队列）、 Sleuth （链路追踪） |

## 6.2 Spring Cloud 5 大核心组件详解（新 PPT 原话 + 配置代码！）

### 1. Nacos（服务注册发现 + 配置管理）

- 5 大核心功能（必背数字 5s 和 30s！）： ① 服务注册： 发 REST 请求向 Nacos Server 注册自身服务； ② 服务心跳： 默认每 5s 发一次心跳维护可用状态，防止被剔除； ③ 服务同步： 集群间互相同步实例信息保证一致性； ④ 服务发现： 消费者拉取注册清单（地址、端口、服务名、集群名）缓存在本地并定时刷新； ⑤ 服务健康检查： 实例超过 30s 无心跳，直接剔除！
- Spring Boot 接入 Nacos 4 步： ① pom.xml 加 spring-cloud-starter-alibaba-nacos-discovery 依赖；② application.yml 配置 spring.application.name: service-name 与 spring.cloud.nacos.discovery.server-addr: 127.0.0.1:8848 ；③ 启动类加 @EnableDiscoveryClient 开启注册发现；④ 单机运行 startup.cmd -m standalone 启动 Nacos，访问 http://localhost:8848/nacos 控制台查看。

### 2. LoadBalancer（客户端负载均衡）

- 定位： 属于 客户端负载均衡 （“发给哪台机器”的计算逻辑运行在调用方代码里）， 主要针对内部服务调用 （如订单服务调支付服务，不经过外部网关）。
- 2 种负载均衡策略： ① 轮询（默认）： 维护自增计数器对实例数取模（0→1→2→0 循环）；② 随机选择： 随机选一台后端实例。

### 3. Gateway（API 服务网关）

- 定位： 独立运行的 Spring Boot 应用（也会注册到 Nacos），是后端微服务的 唯一外部入口 ，防止内部服务直接对外暴露。
- 4 大核心功能： ① 权限控制 （统一鉴权拦截）；② 动态路由 （不处理业务，按规则转发请求）；③ 负载均衡 （针对 外部请求 ，用 lb://服务名 ）；④ 限流 （针对 外部流量 ，管不到内部服务互调）。
- 核心 application.yml 路由配置与 8 步调用链： spring: cloud: gateway: routes: - id: product-service # 唯一路由 ID uri: lb://product-service # lb:// 表示启用 LoadBalancer 负载均衡调用 Nacos 中的 product-service predicates: # 路由匹配条件 - Path=/product/** # 命中 /product/** 时转发给 product-service 完整调用流程： 客户端请求 http://网关IP:8080/product/list → Gateway 匹配 Path=/product/** → 读 uri: lb://product-service → 识别 lb:// 交 LoadBalancer → 去 Nacos 查实例列表 → 轮询选 1 台（如 192.168.1.20:8081 ）→ 改写 URL 并转发。

### 4. OpenFeign（声明式内部服务调用）

- 定义： 声明式 Web Service 客户端，用于 服务内部之间调用（不经网关） ，让远程调用像本地调 Service 一样简单！
- 核心写法： 定义接口标 @FeignClient(value = "product-service", path = "/product") （ value 填目标微服务名），方法上写 @GetMapping("/{productId}") ProductInfo getProductById(@PathVariable("productId") Integer productId); ；消费方 @Autowired private ProductApi productApi; 直接调用，OpenFeign 自动拼 URL 并从 Nacos 解析真实 IP 发起远程调用。

### 5. Sentinel（内部服务熔断降级 + 限流）

- 定位： 与网关限流不同，Sentinel 主要针对内部服务限流与熔断降级 ，防止单点故障引发 级联雪崩效应 （保护服务不被不稳定下游拖垮）。
- 熔断 3 种状态转换（借鉴电路保险丝原理，必背！）： ① Closed （闭合）： 正常处理请求，统计异常指标； ② Open （熔断开启）： 异常率超阈值触发，拒绝所有请求并快速失败返回预设 fallback 降级响应； ③ Half-Open （半开）： 试探性放行部分请求，验证下游是否恢复。
- Sentinel 4 种流控算法（必背！）： ① 直接拒绝 （QPS 超阈值立刻拒绝）；② Warm Up （冷启动预热，逐步放开流量防突发压垮）；③ 排队等待 （超时等待控制处理速率）；④ 匀速排队 （精确控制请求间隔，保持稳定速率）。

## 第七部分：极细简答题“请说出什么是 XXX”名词解释速查大典（72 条原话秒抄！）

针对老师 “问得极其具体，例如请说出什么是 XXX” 的出题特点，本部分把全范围（Servlet/JSP/Tomcat、Spring/AOP/MVC、JDBC、Spring Boot 入门/核心/数据访问/JWT、微服务与 Spring Cloud）所有可能单独抽考的 72 个核心概念 提炼成 标准原话定义 ，考场直接按模块一秒定位抄写！

## 7.1 Servlet / JSP / Tomcat 名词解释（14 条）

| 考题关键词（什么是 XXX） | 标准考场答题原话 |
| --- | --- |
| 1. Servlet | 运行在 Web 服务器（如 Tomcat）中的 Java 类，遵循 Servlet 规范，专门负责接收 HTTP 请求、处理业务逻辑并响应动态结果。 |
| 2. HttpServlet | Servlet 规范中专门处理 HTTP 协议请求的抽象父类；自定义 Servlet 需继承它并重写 doGet() 或 doPost() 。 |
| 3. Servlet 生命周期 | 由 Web 容器管理：加载类并创建实例 → 调用 init() 初始化（仅1次）→ 每次请求调 service() 自动分发给 doGet/doPost → 容器关闭调 destroy() 销毁（仅1次）。 |
| 4. @WebServlet | Servlet 3.0+ 注解（如 @WebServlet("/login") ），将 URL 路径直接映射到 Servlet 类，替代传统 web.xml 配置。 |
| 5. Filter（过滤器） | Servlet 三大高级特性之一，位于客户端与目标资源之间，实现 javax.servlet.Filter （ init/doFilter/destroy ），拦截请求做统一编码、敏感词过滤、权限校验等。 |
| 6. FilterChain（过滤器链） | 多个过滤器串联组成的执行链； doFilter() 中调用 chain.doFilter(request, response) 表示放行请求给下一节点。 |
| 7. Listener（监听器） | Servlet 高级特性之一，监听 context 、 session 、 request 等对象的生命周期事件或属性变更。 |
| 8. JSP | Java Server Pages，运行在服务器端的脚本程序，在静态 HTML 中嵌入 Java 代码和标签动态生成 HTML，实现页面显示与数据处理分离，一次编译多次多处运行。 |
| 9. JSTL 与 EL | JSTL 是 Sun 制定的 JSP 标准标签库（如 <c:forEach> ），EL 是表达式语言（ \${变量} ），共同减少 JSP 脚本复杂度。 |
| 10. JSP 9 大内置对象 | 由服务器自动创建、无需 new 即可使用的 9 个对象，常用 5 个： request 、 response 、 session 、 application 、 out （另 4 个： pageContext/config/page/exception ）。 |
| 11. JavaBean | 封装和传递数据的 Java 类，3 大特征：公共无参构造方法、所有属性 private 私有、每属性提供公共 getXxx()/setXxx() 。 |
| 12. MVC 架构 | Model（JavaBean 封装数据）、View（JSP 渲染展示不含业务逻辑）、Controller（Servlet 接收请求、调模型、决定转发哪个 JSP）。 |
| 13. Tomcat | Apache Jakarta 项目的开源轻量级 Web 应用服务器，主要功能是 JSP 和 Servlet 的容器。 |
| 14. WEB-INF 与 WAR 包 | WEB-INF 是受保护核心目录（不可删改，含 lib 外部 jar 与 web.xml ）；WAR 是发布包，放入 webapps 运行 bin/startup.bat 发布。 |

## 7.2 Spring / AOP / Spring MVC 名词解释（22 条）

| 考题关键词（什么是 XXX） | 标准考场答题原话 |
| --- | --- |
| 15. IoC（控制反转） | “控制”指对象创建的控制权（new），“反转”指控制权从程序员反转给 Spring 容器自动控制，统一管创建、依赖、销毁，实现高内聚低耦合。 |
| 16. Spring Bean | 被 Spring IoC 容器管理的对象即为 Spring Bean（注意：不是 JavaBean，Service/Dao/Controller 都是 Spring Bean）。 |
| 17. DI（依赖注入） | 容器创建对象时自动将其依赖的其它对象注入赋值，无需手动 new 或 set，是实现 IoC 的具体手段。 |
| 18. Bean 6 种作用域 | 决定 Bean 存活规则（XML scope 或 @Scope ）： singleton （默认单例）、 prototype （原型）、 request 、 session 、 application 、 globalSession 。 |
| 19. @Component 及衍生注解 | 声明类由 Spring 管理（默认 id 为类名首字母小写）；3 个功能相同的语义衍生注解： @Controller 、 @Service 、 @Repository 。 |
| 20. @Autowired | Spring 专属注入注解，默认按类型（ byType ），同类型多个才按名，仍冲突抛 NoUniqueBeanDefinitionException 。 |
| 21. @Resource | JDK 标准注入注解，默认按名称（ byName ），按名找不到才降级按类型（ byType ），含 name/type 属性。 |
| 22. @Qualifier | 必须配 @Autowired 使用的消歧注解，多同类型 Bean 冲突时显式指定 Bean 名称精准装配。 |
| 23. AOP（面向切面编程） | 通过运行期动态代理（JDK/CGLIB）将日志、事务、安全等横切通用逻辑抽离为切面并无侵入织入业务代码。 |
| 24. 切面/连接点/切点/通知 | 切面（Aspect）= 切点 + 通知；连接点（JoinPoint）是可被拦截的所有方法；切点（Pointcut）筛选目标方法；通知（Advice）分前置/后置/返回后/异常/环绕 5 种。 |
| 25. @Transactional | 基于 AOP 的声明式事务注解，标在 Service 方法/类上实现非侵入式事务（ACID、4 隔离级别、传播机制）。 |
| 26. Spring MVC | 基于 Servlet 封装的高层 Web 框架，按 MVC 处理 HTTP 请求，核心类 DispatcherServlet 本质是 Servlet。 |
| 27. DispatcherServlet | 前端控制器，Spring MVC 的“大脑”和唯一入口，负责接收请求、分发请求及协调其他组件工作。 |
| 28. HandlerMapping | 处理器映射器，建立 HTTP 请求（URL、请求方式）与具体 Controller 方法之间的映射关系。 |
| 29. HandlerAdapter | 处理器适配器，负责调用 Controller 方法，包括传入参数解析、类型转换和方法执行。 |
| 30. ViewResolver | 视图解析器（如 InternalResourceViewResolver ），按 prefix + 逻辑视图名 + suffix 将逻辑视图名解析为真实物理页面路径。 |
| 31. @RequestMapping | 核心路由映射注解，可标在类上（父路径）和方法上（子路径），最终访问路径 = 类路径 + 方法路径。 |
| 32. @RequestParam | 绑定 GET/POST 的 ? 查询参数或表单参数，主要解决前后端参数名不一致问题。 |
| 33. @PathVariable | 提取 URL 路径 / 中间 {占位符} 里的数据（非 ? 后参数），是 RESTful 风格核心体现。 |
| 34. @RequestBody / @ResponseBody | @RequestBody 将 POST 的 JSON 请求体反序列化为 Java 对象； @ResponseBody 将返回值经 Jackson 转 JSON 写入响应体。 |
| 35. @RestController | 组合注解，等价于 @Controller + @ResponseBody ，类内所有方法返回值均自动转为 JSON。 |
| 36. 数据绑定与拦截器 | 数据绑定 含正向绑定（Model→View 回显）和逆向绑定（Request→Model 封装）。 拦截器（Interceptor） 实现 HandlerInterceptor （ preHandle/postHandle/afterCompletion ），是 AOP 在 Web 层的实现，专注拦截 Controller。 |

## 7.3 JDBC / Spring Boot / 数据访问 / JWT / 微服务名词解释（36 条）

| 考题关键词（什么是 XXX） | 标准考场答题原话 |
| --- | --- |
| 37. JDBC | Java Database Connectivity，Java 连接和存取数据库的统一 API，由上层 JDBC API 和下层 JDBC 驱动程序 API 两层组成。 |
| 38. PreparedStatement | JDBC 预编译 SQL 对象，支持 ? 占位符（编号从 1 开始），防 SQL 注入且效率高于普通 Statement 。 |
| 39. ResultSet | JDBC 执行 executeQuery() 返回的结果集，相当于一张内存子表，用 while(rs.next()) 逐行读取。 |
| 40. Spring Boot 与关系 | 简化 Spring 初始搭建与开发的脚手架；与 Spring 是“基础框架”与“脚手架”互补关系： Spring Boot ≈ Spring + 自动配置 + 快速启动支持 。 |
| 41. 约定优于配置（COC） | 框架预设默认行为（如视图默认在 templates/ 、静态资源在 static/ ），遵循约定即可直接使用，偏离时才显式配置。 |
| 42. Starter（起步依赖） | 开箱即用的依赖聚合模块（如 spring-boot-starter-web ），解决“一键下载”兼容依赖包问题；自动配置则负责据此实例化 Bean 入容器。 |
| 43. @SpringBootApplication | 启动类核心组合注解，由 @SpringBootConfiguration （根配置类）+ @EnableAutoConfiguration （自动配置开关）+ @ComponentScan （组件扫描）组成。 |
| 44. AutoConfigurationImportSelector | 自动配置的“大脑”，扫描所有 jar 中的 META-INF/spring.factories 加载候选自动配置类，再经 @Conditional 过滤注册。 |
| 45. @ConditionalOnMissingBean | 自动配置实现“用户自定义优先”的条件注解：若容器已有用户自定义同类型 Bean，则自动配置自动退让。 |
| 46. 配置读取 3 方式 | ① Environment 类（ env.getProperty 读运行时环境变量）；② @Value("\${key}") （单属性注入）；③ @ConfigurationProperties(prefix="...") （最推荐批量绑定 Bean）。 |
| 47. SLF4J 与 4 日志级别 | Spring Boot 默认日志接口（配 Lombok @Slf4j ）；4 级别由低到高： DEBUG < INFO < WARN < ERROR ，打印等于及高于设定级别的日志。 |
| 48. Actuator | Spring Boot 内置的准生产应用监控模块，开箱即用提供健康检查、性能指标、请求追踪等监控端点。 |
| 49. ORM | 对象关系映射，把数据库表/行/列映射为 Java 类/对象/属性，实现面向对象操作数据库。 |
| 50. JPA 与 Spring Data JPA | JPA 是官方 Java 持久化规范；Spring Data JPA 在其上提供抽象，继承 JpaRepository<T,ID> 即获动态代理实现类，免写 CRUD。 |
| 51. JPQL 与 @Modifying | JPQL 是操作实体类名和属性名的面向对象查询语言； @Query 写更新/删除时必须同时加 @Modifying 和 @Transactional 。 |
| 52. 懒加载与级联（JPA） | 懒加载（ FetchType.LAZY ）访问子属性时才发 SQL；级联（ CascadeType.ALL ）保存/删除主实体时联动操作子实体。 |
| 53. MyBatis 与 #{} vs \${} | 半自动化、以 SQL 为中心的持久层框架； #{} 预编译占位防 SQL 注入， \${} 字符串拼接有注入风险。 |
| 54. @Mapper / @MapperScan | 扫描 MyBatis 接口生成实现类注册到容器；启动类加 @MapperScan 后各接口无需逐个加 @Mapper 。 |
| 55. resultMap / association / collection | <resultMap> 手动列-属性映射； <association> 多对一嵌套对象； <collection> 一对多嵌套集合。 |
| 56. REST / RESTful API | 表现层状态转化架构风格，5 特点：以资源为中心（URI无动词）、统一 HTTP 方法（GET/POST/PUT/DELETE）、无状态、Accept 表现层、状态码自描述。 |
| 57. ResponseEntity | 可同时精准控制 HTTP 状态码 + 响应头 + 响应体 三要素的响应包装类。 |
| 58. Redis 与 @Cacheable | ANSI C 编写的内存 Key-Value 数据库（纯内存、单线程模型）； @Cacheable 自动查缓存/未命中查库回填（配 @EnableCaching/@CachePut/@CacheEvict ）。 |
| 59. JWT（JSON Web Token） | 基于 Token 的无状态认证机制，解决传统 Session 状态耦合/内存大/跨域/劫持 4 弊端；三段结构： Header（算法类型）.Payload（载荷不加密勿存密码）.Signature（私钥签名防篡改） 。 |
| 60. OncePerRequestFilter | Spring Security 中确保每次请求只执行一次的过滤器基类，常用于继承实现 JwtAuthenticationFilter 提取 Bearer <token> 。 |
| 61. SecurityContextHolder | Spring Security 安全上下文持有者，存放当前已认证用户的 Authentication 凭证对象，后续请求凭此通过 authenticated() 放行。 |
| 62. BCryptPasswordEncoder | Spring Security 推荐的密码编码器，用于用户密码的安全加密与校验比对。 |
| 63. AuthenticationManager | Spring Security 认证管理器，调用 authenticate() 委托 DaoAuthenticationProvider + UserDetailsService 查库验密。 |
| 64. 单体架构 vs 微服务架构 | 单体将全功能打成一个 war/jar，难扩展维护且技术栈受限；微服务按业务拆分为独立部署、独立数据库、可用不同技术栈的轻量服务，易扩展且故障隔离。 |
| 65. Spring Cloud 与 Boot 关系 | Spring Cloud 基于 Spring Boot；Spring Boot 构建单个服务（地基），Spring Cloud 管理多个服务（上层建筑）。 |
| 66. Nacos | Alibaba 服务注册发现与配置管理中心，5 大功能：服务注册、服务心跳（默认 5s ）、服务同步、服务发现、健康检查（超时 30s 剔除）。 |
| 67. @EnableDiscoveryClient | 标注在 Spring Boot 启动类上的注解，用于开启微服务的自动注册与发现能力。 |
| 68. LoadBalancer | Spring 官方客户端负载均衡组件，主要针对 内部服务调用 ，支持 轮询 （取模）和 随机选择 2 种策略。 |
| 69. Gateway（服务网关） | 微服务系统唯一外部入口（独立 Spring Boot 应用），4 大功能：权限控制、动态路由（ predicates + lb:// ）、外部负载均衡、外部限流。 |
| 70. OpenFeign | 声明式 Web Service 客户端，用于 内部服务互调（不经网关） ，通过 @FeignClient(value="服务名") 让远程调用如调本地方法。 |
| 71. Sentinel 熔断 3 状态 | 保护内部服务防级联雪崩；熔断 3 状态： Closed （正常统计）、 Open （熔断拒绝并走 fallback）、 Half-Open （半开试探恢复）。 |
| 72. Sentinel 4 种流控算法 | 直接拒绝 （超 QPS 立刻拒）、 Warm Up （冷启动预热逐步放量）、 排队等待 （超时等待控速）、 匀速排队 （精确控制请求间隔）。 |

## 第八部分：全书双索引（精确页码速查表）

考场遇到“请说出什么是 XXX”或忘了某个注解/语法怎么写？直接在此按 A–Z 英文/注解 或 中文考点分类 定位精确页码！

## 索引 A：英文术语 / 注解 / 类名 / 标签 A–Z 速查索引

## 索引 B：中文高频考点 & 简答/编程题 分类速查索引
