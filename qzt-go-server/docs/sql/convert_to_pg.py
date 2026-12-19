#!/usr/bin/env python3
"""convert_to_pg.py — 把 MySQL 基线 qztgo.sql 转换为 PostgreSQL 基线 qztgo_pg.sql。

用途:私有化部署在 PostgreSQL 上初始化空库(MySQL 仍是生产默认方言)。
用法:
    python3 convert_to_pg.py [源文件] [目标文件]   # 默认 docs/sql/qztgo.sql → docs/sql/qztgo_pg.sql

转换口径:
  · 去掉 CREATE DATABASE / USE / SET NAMES / FOREIGN_KEY_CHECKS(PG 用 createdb 建库);
  · 反引号去引号,表/列名按 PG 默认小写(项目全部为小写标识符);
  · 类型映射:bigint unsigned AUTO_INCREMENT→bigserial、int→integer、tinyint→smallint、
    datetime(3)→timestamp(3)、longtext/mediumtext→text、json→jsonb、enum(...)→varchar(64);
  · 去掉 UNSIGNED / CHARACTER SET / COLLATE / COMMENT / ON UPDATE CURRENT_TIMESTAMP;
  · KEY 索引拆成独立 CREATE INDEX;UNIQUE KEY 变表内 UNIQUE 约束;
  · 表 COMMENT 生成 COMMENT ON TABLE / COLUMN;
  · INSERT IGNORE→ON CONFLICT DO NOTHING;ON DUPLICATE KEY UPDATE→ON CONFLICT(主键) DO UPDATE
    SET col=EXCLUDED.col;
  · 字符串字面量里的 MySQL 反斜杠转义转成 PG 标准写法。
"""
import re
import sys


def split_statements(sql: str):
    """按顶层分号切分语句,跳过单引号/双引号/反引号/-- 行注释内部;返回 (前导文本, 语句) 列表。"""
    stmts, buf, i, n = [], [], 0, len(sql)
    while i < n:
        ch = sql[i]
        if ch in ("'", '"', '`'):
            q = ch
            j = i + 1
            while j < n:
                if sql[j] == '\\' and q != '`':
                    j += 2
                    continue
                if sql[j] == q:
                    if j + 1 < n and sql[j + 1] == q:  # '' 转义
                        j += 2
                        continue
                    break
                j += 1
            buf.append(sql[i : j + 1])
            i = j + 1
            continue
        if ch == '-' and sql.startswith('--', i):
            j = sql.find('\n', i)
            if j < 0:
                j = n
            buf.append(sql[i:j])
            i = j
            continue
        if ch == ';':
            stmts.append(''.join(buf))
            buf = []
            i += 1
            continue
        buf.append(ch)
        i += 1
    tail = ''.join(buf)
    if tail.strip():
        stmts.append(tail)
    return stmts


TYPE_MAP = [
    (r'\bbigint\s+unsigned\b', 'bigint'),
    (r'\bint\s+unsigned\b', 'integer'),
    (r'\bmediumint\b', 'integer'),
    (r'\btinyint\(1\)\b', 'smallint'),
    (r'\btinyint\b', 'smallint'),
    (r'\bint\b', 'integer'),
    (r'\bdouble\b', 'double precision'),
    (r'\bdatetime\(3\)\b', 'timestamp(3)'),
    (r'\bdatetime\b', 'timestamp'),
    (r'\blongtext\b', 'text'),
    (r'\bmediumtext\b', 'text'),
    (r'\btinytext\b', 'text'),
    (r'\bjson\b', 'jsonb'),
]

MYSQL_ESCAPE = {'\\': '\\', "'": "''", '"': '"', 'n': '\n', 'r': '\r', 't': '\t', '0': '', 'b': '\b', 'Z': '\x1a'}


def convert_string_escapes(stmt: str) -> str:
    """把 MySQL 字符串里的反斜杠转义改成 PG 标准字符串写法(保留字符串外的内容)。"""
    out, i, n = [], 0, len(stmt)
    while i < n:
        ch = stmt[i]
        if ch != "'":
            out.append(ch)
            i += 1
            continue
        j = i + 1
        body = []
        while j < n:
            c = stmt[j]
            if c == '\\' and j + 1 < n:
                body.append(MYSQL_ESCAPE.get(stmt[j + 1], stmt[j + 1]))
                j += 2
                continue
            if c == "'":
                if j + 1 < n and stmt[j + 1] == "'":
                    body.append("'" * 2)
                    j += 2
                    continue
                break
            body.append(c)
            j += 1
        out.append("'" + ''.join(body) + "'")
        i = j + 1
    return ''.join(out)


# 由 Go 模型推导出的 bool 列(表,列):tinyint(1) 在 PG 用 boolean,种子里的 0/1 同步改写
BOOL_COLS = set()


def collect_bool_columns(root='internal/model'):
    """扫描 Go 模型:Go 字段为 bool 的列在 PG 建为 boolean(MySQL 侧仍是 tinyint)。"""
    import glob
    files = glob.glob(root + '/**/*.go', recursive=True)
    src = {f: open(f, encoding='utf-8').read() for f in files}
    tbl = {}
    for text in src.values():
        for m in re.finditer(r'func \((\w+)\) TableName\(\) string \{\s*return "([^"]+)"', text):
            tbl[m.group(1)] = m.group(2)
    found = set()
    for text in src.values():
        cur = None
        for line in text.split('\n'):
            sm = re.match(r'type (\w+) struct', line)
            if sm:
                cur = sm.group(1)
                continue
            if line.startswith('}'):
                cur = None
                continue
            bm = re.match(r'\s*(\w+)\s+bool\s*`([^`]*)`', line)
            if bm and cur and 'gorm:"-"' not in bm.group(2):
                tag = bm.group(2)
                cm = re.search(r'column:(\w+)', tag)
                col = cm.group(1) if cm else re.sub(r'(?<!^)([A-Z])', r'_\1', bm.group(1)).lower()
                if cur in tbl:
                    found.add((tbl[cur], col))
    return found


def rewrite_bool_values(s: str) -> str:
    """把 INSERT 中 bool 列的 0/1 字面量改成 false/true(PG boolean 列)。"""
    m = re.match(r'(INSERT\s+INTO\s+"?(\w+)"?\s*\()([^)]*)(\)\s*VALUES\s*)(.*)$', s, re.I | re.S)
    if not m:
        # INSERT ... SELECT:改写 SELECT 列表里对应位置的 0/1
        m2 = re.match(r'(INSERT\s+INTO\s+"?(\w+)"?\s*\()([^)]*)(\)\s*SELECT\s+)(.*)$', s, re.I | re.S)
        if not m2:
            return s
        table = m2.group(2)
        cols = [c.strip().strip('"') for c in m2.group(3).split(',')]
        idxs = [i for i, c in enumerate(cols) if (table, c) in BOOL_COLS]
        if not idxs:
            return s
        rest = m2.group(5)
        fm = re.search(r'\s+(FROM|WHERE|UNION)\s+', rest, re.I)
        sel, tail = (rest[: fm.start()], rest[fm.start():]) if fm else (rest, '')
        exprs = split_top_level(sel)
        for i in idxs:
            if i < len(exprs):
                v = exprs[i].strip()
                if v in ('1', "'1'"):
                    exprs[i] = ' true'
                elif v in ('0', "'0'"):
                    exprs[i] = ' false'
        return m2.group(1) + m2.group(3) + m2.group(4) + ','.join(exprs) + tail
    table = m.group(2)
    cols = [c.strip().strip('"') for c in m.group(3).split(',')]
    idxs = [i for i, c in enumerate(cols) if (table, c) in BOOL_COLS]
    if not idxs:
        return s
    rest = m.group(5)
    od = re.search(r'\bON\s+DUPLICATE\s+KEY\b', rest, re.I)
    tail = ''
    if od:
        tail = rest[od.start():]
        rest = rest[: od.start()]
    tuples = split_top_level(rest.strip().rstrip(';'))
    new_tuples = []
    for tp in tuples:
        inner = tp.strip()
        if not (inner.startswith('(') and inner.endswith(')')):
            new_tuples.append(tp)
            continue
        vals = split_top_level(inner[1:-1])
        for i in idxs:
            if i < len(vals):
                v = vals[i].strip()
                if v in ('1', "'1'"):
                    vals[i] = 'true'
                elif v in ('0', "'0'"):
                    vals[i] = 'false'
        new_tuples.append('(' + ','.join(vals) + ')')
    return m.group(1) + m.group(3) + m.group(4) + ','.join(new_tuples) + tail


def strip_index_cols(cols: str) -> str:
    """去掉 MySQL 索引前缀长度,如 \"title\"(20) → \"title\"(PG 不支持前缀索引)。"""
    return re.sub(r'("?[A-Za-z0-9_]+"?)\s*\(\s*\d+\s*\)', r'\1', cols)


def strip_backticks(s: str) -> str:
    """反引号 → PG 双引号(统一小写标识符,顺带避开 group/type 等保留字)。"""
    return s.replace('`', '"')


def split_top_level(body: str, sep=','):
    """按顶层分隔符切分(忽略括号/引号内部)。"""
    parts, depth, start, i, n = [], 0, 0, 0, len(body)
    while i < n:
        ch = body[i]
        if ch in ("'", '"'):
            q = ch
            j = i + 1
            while j < n:
                if body[j] == '\\' and q == "'":
                    j += 2
                    continue
                if body[j] == q:
                    if j + 1 < n and body[j + 1] == q:
                        j += 2
                        continue
                    break
                j += 1
            i = j + 1
            continue
        if ch == '(':
            depth += 1
        elif ch == ')':
            depth -= 1
        elif ch == sep and depth == 0:
            parts.append(body[start:i])
            start = i + 1
        i += 1
    parts.append(body[start:])
    return parts


def map_type(col: str) -> str:
    for pat, repl in TYPE_MAP:
        col = re.sub(pat, repl, col, flags=re.I)
    # enum('a','b') → varchar(64)
    col = re.sub(r'\benum\s*\([^)]*\)', 'varchar(64)', col, flags=re.I)
    col = re.sub(r'\bset\s*\([^)]*\)', 'varchar(255)', col, flags=re.I)
    # 整型显示宽度/位宽 smallint(1)、int(11)、bigint(20) → 去掉括号
    col = re.sub(r'\b(smallint|integer|bigint)\s*\(\s*\d+\s*\)', r'\1', col, flags=re.I)
    return col


def convert_create_table(stmt: str, table_comments: list, index_stmts: list, fk_stmts: list):
    m = re.search(r'CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?`?([A-Za-z0-9_]+)`?\s*\((.*)\)\s*(ENGINE[^;]*)?$', stmt, re.S | re.I)
    if not m:
        return None
    table, body, tail = m.group(1), m.group(2), m.group(3) or ''
    parts = split_top_level(body)
    cols, constraints, keys = [], [], []
    for raw in parts:
        part = re.sub(r'/\*!\d*\s*(.*?)\*/', r'\1', raw.strip(), flags=re.S)
        if not part:
            continue
        if re.match(r'^(PRIMARY\s+KEY|UNIQUE\s+KEY|UNIQUE\s+INDEX|KEY|INDEX|FULLTEXT|CONSTRAINT|FOREIGN)', part, re.I):
            pm = re.match(r'PRIMARY\s+KEY\s*\((.*)\)$', part, re.I)
            if pm:
                constraints.append('PRIMARY KEY (' + strip_backticks(pm.group(1)) + ')')
                continue
            um = re.match(r'UNIQUE\s+(?:KEY|INDEX)\s+`?([A-Za-z0-9_]+)`?\s*\((.*)\)$', part, re.I)
            if um:
                # PG 的约束名(及其隐式索引名)全库唯一,加表名前缀防冲突
                constraints.append(f'CONSTRAINT "{table}_{um.group(1)}" UNIQUE ({strip_backticks(um.group(2))})')
                continue
            km = re.match(r'(?:KEY|INDEX)\s+`?([A-Za-z0-9_]+)`?\s*\((.*)\)$', part, re.I)
            if km:
                keys.append((km.group(1), strip_index_cols(strip_backticks(km.group(2)))))
                continue
            # FULLTEXT(nGram 解析器等 PG 无对应实现):跳过,搜索走 LIKE/其他方式
            if re.match(r'FULLTEXT', part, re.I):
                continue
            if re.match(r'CONSTRAINT.*FOREIGN\s+KEY', part, re.I | re.S):
                fk_stmts.append(f'ALTER TABLE {table} ADD {strip_backticks(part).rstrip()[:-0] if False else strip_backticks(part)};'.replace(';', ' NOT VALID;'))
                continue
            constraints.append(strip_backticks(part))
            continue
        # 列定义
        cm = re.match(r'`?([A-Za-z0-9_]+)`?\s+(.*)$', part, re.S)
        if not cm:
            continue
        col, rest = cm.group(1), cm.group(2)
        comment = None
        com = re.search(r"\s+COMMENT\s+'((?:[^'\\]|\\.|'')*)'", rest, re.I)
        if com:
            comment = com.group(1).replace("''", "'").replace("\\'", "'")
            rest = rest[: com.start()] + rest[com.end() :]
        auto_inc = bool(re.search(r'\bAUTO_INCREMENT\b', rest, re.I))
        rest = re.sub(r'\bAUTO_INCREMENT\b', '', rest, flags=re.I)
        rest = re.sub(r'\bUNSIGNED\b', '', rest, flags=re.I)
        rest = re.sub(r'\bCHARACTER\s+SET\s+\w+', '', rest, flags=re.I)
        rest = re.sub(r'\bCOLLATE\s+\w+', '', rest, flags=re.I)
        rest = re.sub(r'\bON\s+UPDATE\s+CURRENT_TIMESTAMP(\(\d\))?', '', rest, flags=re.I)
        rest = map_type(rest)
        rest = re.sub(r'CURRENT_TIMESTAMP\s*\(\s*3\s*\)', 'now()', rest, flags=re.I)
        if (table, col) in BOOL_COLS:
            rest = re.sub(r'^smallint\b', 'boolean', rest, flags=re.I)
            rest = re.sub(r"DEFAULT\s+'?0'?", 'DEFAULT false', rest, flags=re.I)
            rest = re.sub(r"DEFAULT\s+'?1'?", 'DEFAULT true', rest, flags=re.I)
        rest = re.sub(r'\s+', ' ', rest).strip().rstrip(',')
        if auto_inc:
            if re.match(r'bigint\b', rest, re.I):
                rest = re.sub(r'^bigint\b', 'bigserial', rest, flags=re.I)
            elif re.match(r'integer\b', rest, re.I):
                rest = re.sub(r'^integer\b', 'serial', rest, flags=re.I)
        cols.append(f'  "{col}" {rest}'.rstrip())
        if comment:
            table_comments.append((table, col, comment))
    lines = ['CREATE TABLE IF NOT EXISTS ' + table + ' (']
    lines.append(',\n'.join(cols + constraints))
    lines.append(');')
    for name, cols_ in keys:
        index_stmts.append((table, name, cols_))
    tm = re.search(r"COMMENT='((?:[^'\\]|\\.)*)'", tail)
    if tm:
        table_comments.append((table, None, tm.group(1).replace("''", "'")))
    return '\n'.join(lines)


def convert_insert(stmt: str, pk_map: dict):
    s = strip_backticks(stmt).strip()
    s = rewrite_bool_values(s)
    s = re.sub(r'^INSERT\s+IGNORE\s+INTO', 'INSERT INTO', s, flags=re.I)
    ignore = bool(re.search(r'^INSERT\s+IGNORE', stmt, re.I))
    m = re.match(r'INSERT\s+INTO\s+"?([A-Za-z0-9_]+)"?', s, re.I)
    table = m.group(1) if m else None
    od = re.search(r'ON\s+DUPLICATE\s+KEY\s+UPDATE\s+(.*)$', s, re.I | re.S)
    if od:
        head = s[: od.start()].rstrip()
        # MySQL 8 的 VALUES 行别名(PG 不支持):INSERT ... VALUES (...) AS alias ON DUPLICATE
        am = re.search(r'\bAS\s+([A-Za-z0-9_]+)\s*$', head, re.I)
        alias = am.group(1) if am else None
        if alias:
            head = head[: am.start()].rstrip()
        sets = []
        for piece in split_top_level(od.group(1)):
            pm = re.match(r'\s*"?([A-Za-z0-9_]+)"?\s*=\s*VALUES\s*\(\s*"?([A-Za-z0-9_]+)"?\s*\)\s*', piece, re.I)
            if pm:
                sets.append(f'"{pm.group(1)}" = EXCLUDED."{pm.group(2)}"')
            else:
                val = piece.strip()
                if alias:
                    val = re.sub(r'\b' + re.escape(alias) + r'\.', 'EXCLUDED.', val)
                sm = re.match(r'"?(\w+)"?\s*=\s*"?\1"?$', val)
                if sm:
                    val = f'"{sm.group(1)}" = "{table}"."{sm.group(1)}"'
                sets.append(val)
        target = ''
        pk = pk_map.get(table or '')
        if table == 'casbin_rule':
            # 该表除主键外还有 (ptype,v0..v5) 唯一索引,PG 无法用单一 conflict target 覆盖
            s = head + ' ON CONFLICT DO NOTHING'
        else:
            if pk:
                target = '(' + ', '.join(pk) + ') '
            s = head + f' ON CONFLICT {target}DO UPDATE SET ' + ', '.join(sets)
    else:
        # 基线可重复导入:普通 INSERT 遇唯一冲突保留先插入的行(与 MySQL 报错后继续的效果一致)
        s = s.rstrip() + ' ON CONFLICT DO NOTHING'
    # MySQL 专有函数/语法
    s = re.sub(r'\bNOW\s*\(\s*3\s*\)', 'now()', s, flags=re.I)
    s = re.sub(r'\bCURRENT_TIMESTAMP\s*\(\s*3\s*\)', 'now()', s, flags=re.I)
    s = re.sub(r'\bFROM\s+DUAL\b', '', s, flags=re.I)
    return s + ';'


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else 'docs/sql/qztgo.sql'
    dst = sys.argv[2] if len(sys.argv) > 2 else 'docs/sql/qztgo_pg.sql'
    sql = open(src, encoding='utf-8').read()
    stmts = split_statements(sql)
    global BOOL_COLS
    BOOL_COLS = collect_bool_columns()
    out = ['-- PostgreSQL 基线:由 docs/sql/convert_to_pg.py 从 qztgo.sql 自动生成,勿手改。',
           '-- 执行前先 createdb 建空库,再 psql -f qztgo_pg.sql。', '']
    table_comments, index_stmts, fk_stmts = [], [], []
    pk_map, serial_tables = {}, []
    deferred_drops = []
    var_defs = {}
    seen_idx = {}
    emitted_idx = 0

    def emit_indexes():
        nonlocal emitted_idx
        while emitted_idx < len(index_stmts):
            table, name, cols_ = index_stmts[emitted_idx]
            emitted_idx += 1
            final = name
            if final in seen_idx and seen_idx[final] != table:
                final = f'{table}_{name}'
            seen_idx[final] = table
            out.append(f'CREATE INDEX IF NOT EXISTS {final} ON {table} ({cols_});')

    # 严格保持源语句顺序(基线里含后置 DROP/清理,顺序影响表是否存在)
    for st in stmts:
        body = st.strip()
        if not body:
            continue
        code = re.sub(r'^\s*(--[^\n]*\n\s*)+', '', body)
        if re.match(r'^(SET\s+NAMES|CREATE\s+DATABASE|USE\s+|SET\s+FOREIGN_KEY_CHECKS|DROP\s+DATABASE)', code, re.I):
            continue
        vm = re.match(r'SET\s+@(\w+)\s*=\s*(.*?)\s*;?$', code, re.I | re.S)
        if vm and ':=' not in code:
            var_defs[vm.group(1)] = vm.group(2).strip()
            continue
        for vk, vv in var_defs.items():
            code = code.replace('@' + vk, '(' + vv + ')')
        if re.match(r'^DROP\s+TABLE', code, re.I):
            drop = strip_backticks(code).rstrip().rstrip(';') + ';'
            # 多表 DROP 是退役模块的终态清理:延后到全部导入之后,避免其后的种子插入缺表
            if ',' in code:
                deferred_drops.append(drop)
            else:
                out.append(drop)
            continue
        if re.match(r'^CREATE\s+TABLE', code, re.I):
            conv = convert_create_table(code, table_comments, index_stmts, fk_stmts)
            if conv:
                out.append(conv)
                pm = re.search(r'PRIMARY KEY \(([^)]*)\)', conv)
                name = re.search(r'CREATE TABLE IF NOT EXISTS (\w+)', conv).group(1)
                pk_map[name] = [c.strip() for c in pm.group(1).split(',')] if pm else []
                if re.search(r'"id"\s+bigserial', conv):
                    serial_tables.append(name)
                emit_indexes()
            continue
        if re.match(r'^INSERT\s+', code, re.I):
            out.append(convert_insert(code, pk_map))
            continue
        # MySQL 幂等 ALTER 守卫块(SET @col/@ddl → PREPARE/EXECUTE/DEALLOCATE):
        # 基线是当前全量 schema,目标列已包含在 CREATE TABLE 中,PG 侧整块丢弃。
        gm = re.match(r"SET\s+@ddl\s*:=\s*IF\s*\(.*?,\s*'((?:[^']|'')*)'", code, re.I | re.S)
        if gm:
            ddl = strip_backticks(gm.group(1).replace("''", "'"))
            ddl = re.sub(r'\s+AFTER\s+"?\w+"?\s*$', '', ddl, flags=re.I)
            cm = re.search(r"\s+COMMENT\s+'((?:[^']|'')*)'", ddl, re.I)
            comment = cm.group(1).replace("''", "'") if cm else None
            if cm:
                ddl = ddl[: cm.start()] + ddl[cm.end():]
            ddl = re.sub(r'\bTINYINT\b(\s*\(\s*\d+\s*\))?', 'smallint', ddl, flags=re.I)
            im = re.match(r'ALTER\s+TABLE\s+"?(\w+)"?\s+ADD\s+(?:INDEX|KEY)\s+"?(\w+)"?\s*\((.*)\)$', ddl.strip(), re.I | re.S)
            if im:
                out.append(f'CREATE INDEX IF NOT EXISTS {im.group(2)} ON {im.group(1)} ({im.group(3)});')
                continue
            ddl = re.sub(r'\bADD\s+COLUMN\b', 'ADD COLUMN IF NOT EXISTS', ddl, flags=re.I)
            ddl = ddl.strip().rstrip(';')
            out.append(ddl + ';')
            if comment:
                tm = re.search(r'ALTER\s+TABLE\s+"?(\w+)"?\s+ADD\s+COLUMN(?:\s+IF\s+NOT\s+EXISTS)?\s+"?(\w+)"?', ddl, re.I)
                if tm:
                    out.append(f'COMMENT ON COLUMN "{tm.group(1)}"."{tm.group(2)}" IS \'{comment.replace(chr(39), chr(39) * 2)}\';')
            continue
        if re.match(r'^(SET\s+@|PREPARE\s|EXECUTE\s|DEALLOCATE\s)', code, re.I):
            continue
        if re.match(r'^(ALTER|LOCK|UNLOCK|DELIMITER)', code, re.I):
            continue
        other = strip_backticks(code)
        other = re.sub(r'\bNOW\s*\(\s*3\s*\)', 'now()', other, flags=re.I)
        other = re.sub(r'\bCURRENT_TIMESTAMP\s*\(\s*3\s*\)', 'now()', other, flags=re.I)
        # MySQL 多表删除 DELETE a FROM t1 a JOIN t2 b ON ... WHERE ... → PG USING 写法
        dm = re.match(
            r'DELETE\s+(\w+)\s+FROM\s+"?(\w+)"?\s+(\w+)\s+JOIN\s+"?(\w+)"?\s+(\w+)\s+ON\s+(.*?)\s+WHERE\s+(.*)$',
            other, re.I | re.S)
        if dm:
            _, t1, a1, t2, a2, on, where = dm.groups()
            other = f'DELETE FROM {t1} {a1} USING {t2} {a2} WHERE {on} AND ({where})'
        # MySQL JSON 函数 → PG jsonb 等价写法(仅覆盖基线实际用到的形态)
        other = re.sub(
            r"JSON_SET\((\w+),\s*'\$\[(\d+)\]\.(\w+)',\s*'((?:[^']|'')*)'\)",
            lambda m: f"jsonb_set({m.group(1)}::jsonb, '{{{m.group(2)},{m.group(3)}}}', to_jsonb('{m.group(4)}'::text))::text",
            other, flags=re.I)
        other = re.sub(
            r"JSON_ARRAY_INSERT\((\w+),\s*'\$\[(\d+)\]',\s*CAST\('((?:[^']|'')*)' AS JSON\)\)",
            lambda m: f"jsonb_insert({m.group(1)}::jsonb, '{{{m.group(2)}}}', '{m.group(3)}'::jsonb)::text",
            other, flags=re.I)
        other = re.sub(r"CAST\('((?:[^']|'')*)'\s+AS\s+JSON\)", lambda m: f"'{m.group(1)}'::jsonb", other, flags=re.I)
        out.append(other.rstrip().rstrip(';') + ';')

    emit_indexes()
    out.extend(fk_stmts)
    for table, col, comment in table_comments:
        safe = comment.replace("'", "''")
        if col:
            out.append(f'COMMENT ON COLUMN "{table}"."{col}" IS \'{safe}\';')
        else:
            out.append(f"COMMENT ON TABLE {table} IS '{safe}';")
    # 显式 id 插入不会推进 serial 序列:导入结束后按最大 id 校正,避免新数据撞主键
    for table in serial_tables:
        out.append(
            f"SELECT setval(pg_get_serial_sequence('{table}', 'id'), "
            f"COALESCE((SELECT MAX(id) FROM {table}), 1));"
        )
    out.extend(deferred_drops)
    open(dst, 'w', encoding='utf-8').write('\n'.join(out) + '\n')
    print(f'wrote {dst}: {len(out)} lines')


if __name__ == '__main__':
    main()
