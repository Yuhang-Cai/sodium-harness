下面按「SQL 语法 → TS 用法 → 项目模板 → 坑」四部分整理，可以直接当速查表用。

---

# 一、SQLite 基础

## 1. 数据类型（只有 5 种）

| 类型 | 存什么 | 例子 |
|---|---|---|
| `INTEGER` | 整数（含布尔 0/1、时间戳） | `1`、`0` |
| `REAL` | 浮点 | `3.14` |
| `TEXT` | 字符串（含 ISO 时间） | `'2026-12-13'` |
| `BLOB` | 二进制 | 序列化的对象 |
| `NULL` | 空 | 未填的值 |

注意 SQLite 是**动态类型**：一列声明 `INTEGER` 也能塞字符串，只是会被"类型亲和性"尽量转换。声明类型主要是给人看的。

## 2. 建表

```sql
CREATE TABLE IF NOT EXISTS student (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,  -- 自增主键
  name   TEXT    NOT NULL,                   -- 不能为空
  age    INTEGER,
  email  TEXT    UNIQUE,                     -- 不允许重复
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

- `PRIMARY KEY`：主键，唯一且非空
- `AUTOINCREMENT`：自增（不写也会自增，写了保证不复用）
- 多列主键：`PRIMARY KEY (a, b)`（你项目里的 `checkpoints` 就是这种）

改表（SQLite 能力有限）：

```sql
ALTER TABLE student ADD COLUMN phone TEXT;
ALTER TABLE student RENAME TO pupil;
DROP TABLE IF EXISTS student;
```

删列、改类型需要重建表（SQLite 不支持直接改）。

## 3. 增

```sql
INSERT INTO student (name, age) VALUES ('张三', 20);

-- 多行
INSERT INTO student (name, age) VALUES ('李四', 21), ('王五', 22);

-- 主键冲突时替换
INSERT OR REPLACE INTO student (id, name, age) VALUES (1, '张三', 21);

-- 冲突时忽略
INSERT OR IGNORE INTO student (id, name) VALUES (1, '重复');
```

## 4. 查（最常用）

```sql
SELECT *                FROM student;                  -- 所有列
SELECT name, age        FROM student;                  -- 指定列
SELECT DISTINCT name    FROM student;                  -- 去重
SELECT * FROM student WHERE age > 20 AND name LIKE '张%';
SELECT * FROM student ORDER BY age DESC LIMIT 10 OFFSET 20;
SELECT * FROM student WHERE id IN (1, 2, 3);
SELECT * FROM student WHERE age BETWEEN 18 AND 30;
SELECT * FROM student WHERE email IS NULL;
```

常用函数：

```sql
SELECT COUNT(*) FROM student;
SELECT length(name), upper(name), substr(name, 1, 2) FROM student;
SELECT coalesce(phone, '无') FROM student;      -- 为空则取默认值
SELECT CAST(age AS TEXT) FROM student;
SELECT datetime('now'), strftime('%Y-%m-%d', 'now');
SELECT json_extract(metadata, '$.step') FROM student;   -- 取 JSON 字段
```

## 5. 聚合 + 分组（你项目里用到的那种）

```sql
SELECT thread_id, COUNT(*) AS n, MAX(checkpoint_id) AS last
FROM   checkpoints
GROUP  BY thread_id
HAVING COUNT(*) > 1
ORDER  BY last DESC;
```

执行顺序永远是：

```
FROM → WHERE → GROUP BY → HAVING → SELECT → DISTINCT → ORDER BY → LIMIT
```

记住这个顺序，「为什么 WHERE 里不能用 SELECT 起的别名」这类问题就都通了。

## 6. 改 / 删

```sql
UPDATE student SET age = 21 WHERE id = 1;
UPDATE student SET age = age + 1;                 -- 全表更新，危险
DELETE FROM student WHERE id = 1;
DELETE FROM student;                              -- 清空表
```

## 7. 连表

```sql
SELECT s.name, c.score
FROM   student s
JOIN   score   c ON c.student_id = s.id;          -- INNER JOIN

SELECT s.name, c.score
FROM   student s
LEFT   JOIN score c ON c.student_id = s.id;       -- 没成绩的也保留，score 为 NULL
```

## 8. 事务 / 索引 / 约束

```sql
BEGIN;
UPDATE a SET x = 1;
UPDATE b SET y = 2;
COMMIT;        -- 失败则 ROLLBACK;

CREATE INDEX IF NOT EXISTS idx_student_name ON student(name);
```

---

# 二、在 TypeScript 里用（better-sqlite3）

## 1. 打开

```ts
import Database from "better-sqlite3";

const db = new Database("./data.db");                    // 读写，不存在则创建
const ro = new Database("./data.db", { readonly: true }); // 只读，文件不存在会报错
db.pragma("journal_mode = WAL");                          // 并发更友好
```

`better-sqlite3` 是**同步 API**，没有 `await`。它比异步驱动快，因为不需要事件循环调度。

## 2. 执行 SQL 的三种方式

```ts
db.exec("CREATE TABLE ...");   // 执行多条语句、不取结果（建表、PRAGMA）
db.prepare("SELECT ...").all(); // 预编译 + 取结果
```

## 3. Statement 的方法

```ts
const stmt = db.prepare("SELECT id, name FROM student WHERE age > ?");

stmt.all(18);      // 所有行 → [ {id:1, name:'张三'}, ... ]
stmt.get(18);      // 第一行 → {id:1, name:'张三'} 或 undefined
stmt.run(...);     // 写操作 → { changes: 1, lastInsertRowid: 3 }
```

变体：

```ts
db.prepare("SELECT name FROM student").pluck().all();   // 直接拿值 → ['张三', ...]
db.prepare("SELECT id, name FROM student").raw().all(); // 直接拿数组 → [[1,'张三'], ...]
db.prepare("SELECT * FROM student").iterate();          // 逐行迭代，省内存
```

## 4. 参数绑定（**永远别拼字符串**）

```ts
// 位置参数 ?
db.prepare("SELECT * FROM student WHERE id = ? AND age > ?").get(1, 18);

// 命名参数 :name 或 @name
db.prepare("SELECT * FROM student WHERE id = :id").get({ id: 1 });

// 写操作同理
db.prepare("INSERT INTO student (name, age) VALUES (:name, :age)").run({ name: "张三", age: 20 });
```

拼字符串的后果是 SQL 注入：

```ts
db.prepare(`SELECT * FROM student WHERE name = '${input}'`);  // ✗ 输入含 ' 就炸
```

## 5. 事务

```ts
const insertMany = db.transaction((rows: {name: string}[]) => {
  const stmt = db.prepare("INSERT INTO student (name) VALUES (?)");
  for (const r of rows) stmt.run(r.name);
});

insertMany([{name:"a"}, {name:"b"}]);   // 注意：要调用返回的函数
// 抛异常自动 ROLLBACK
```

批量写**必须**用事务，否则每行一次磁盘同步，慢几十倍。

## 6. TypeScript 类型

```ts
type Student = { id: number; name: string; age: number | null };

const rows = db.prepare("SELECT * FROM student").all() as Student[];
// 或者用泛型（@types/better-sqlite3 支持）
const rows2 = db.prepare("SELECT * FROM student").all<Student>();
```

`as` 只是**骗编译器**，运行时没有校验 —— 你之前 `as { threadId: string }` 就是这么错的。类型写错不会报运行错误，只会让 IDE 报。

## 7. 关连接

```ts
try { /* ... */ } finally { db.close(); }
```

---

# 三、你项目里的现成模板

```ts
import Database from "better-sqlite3";

// 打开（也可以用 checkpointer.db，省一次连接）
const db = checkpointer.db;

// 1. 列所有会话（最近活跃在前）
const ids = db.prepare(`
  SELECT thread_id
  FROM   checkpoints
  GROUP  BY thread_id
  ORDER  BY MAX(checkpoint_id) DESC
`).pluck().all() as string[];

// 2. 判断会话是否存在
const exists = db.prepare(
  "SELECT 1 FROM checkpoints WHERE thread_id = ? LIMIT 1"
).get(id);

// 3. 取某个会话的最新存档（完整历史）
const latest = db.prepare(`
  SELECT checkpoint FROM checkpoints
  WHERE  thread_id = ?
  ORDER  BY checkpoint_id DESC
  LIMIT  1
`).get(id);

// 4. 统计每个会话的步数
const stats = db.prepare(`
  SELECT thread_id, COUNT(*) AS steps, MAX(checkpoint_id) AS last
  FROM   checkpoints
  GROUP  BY thread_id
  ORDER  BY last DESC
`).all() as { thread_id: string; steps: number; last: string }[];

// 5. 删除一个会话（框架提供的方法，比手写两条 DELETE 安全）
await checkpointer.deleteThread(id);

// 6. 改名（框架没提供，自己写，两张表都要动）
function renameThread(oldId: string, newId: string) {
  if (db.prepare("SELECT 1 FROM checkpoints WHERE thread_id = ? LIMIT 1").get(newId)) {
    throw new Error(`已存在: ${newId}`);
  }
  db.transaction(() => {
    db.prepare("UPDATE checkpoints SET thread_id = ? WHERE thread_id = ?").run(newId, oldId);
    db.prepare("UPDATE writes      SET thread_id = ? WHERE thread_id = ?").run(newId, oldId);
  })();
}
```

---

# 四、常见坑

| 坑 | 说明 |
|---|---|
| 键名大小写 | 列是 `thread_id`，写成 `threadId` 就是 `undefined`（你踩过） |
| `.all()` 返回数组 | 即使一行也是 `[{...}]`，要 `[0].字段` |
| `.get()` 返回对象或 `undefined` | `SELECT 1` 的结果是 `{'1': 1}`，不是裸 `1` |
| SQLite 没有布尔 | 用 `0/1`，读出来也是数字 |
| 没有 Date 类型 | 存 ISO 字符串 `'2026-12-13T10:00:00Z'`，或 Unix 秒 |
| 事务要调用 | `db.transaction(fn)` 返回函数，末尾必须 `()` |
| 只读连接不建文件 | `readonly: true` 时文件不存在直接抛错 |
| 参数不要拼字符串 | 一律用 `?` 或 `:name` |
| `NULL` 不等于空字符串 | `WHERE x = ''` 查不到 `NULL`，要用 `IS NULL` |
| 删除要同时清两张表 | `checkpoints` 和 `writes`，用 `deleteThread` 最稳 |

---

# 五、一句话上手路径

1. 建表：`CREATE TABLE IF NOT EXISTS ...`
2. 写：`db.prepare("INSERT ... VALUES (?)").run(v)`
3. 读一行：`.get(v)`，读多行：`.all()`
4. 条件：`WHERE 列 = ?`，排序：`ORDER BY 列 DESC`，限量：`LIMIT 1`
5. 分组统计：`GROUP BY 列`，聚合值用 `COUNT(*)` / `MAX(...)`
6. 批量改：`db.transaction(() => {...})()`

需要哪块展开（比如 JOIN、JSON 字段、性能），单独说。
