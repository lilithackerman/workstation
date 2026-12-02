# 内容目录

这个目录存放**服务端直接读取的文件**，不需要重启服务端即可刷新。

## 一、知识库文章：`content/articles/`

放 `*.md` 文件，服务端会读取 front-matter 生成列表与正文 HTML。

```yaml
---
title: 文章标题          # 必填
slug: my-article        # 可选，默认用文件名；用于 URL
category: 设计          # 可选，用于左侧分类筛选
tags: [标签A, 标签B]     # 可选
visibility: public      # public 未登录可见；private 需登录
author: 你的名字         # 可选
summary: 一句话摘要      # 可选，列表与搜索使用
order: 1                # 可选，越小越靠前
---
```

正文使用 Markdown（标题、列表、引用、代码块、链接、图片等）。
注意：该文件本身也是 Markdown，请不要把说明文件放进 `articles/`，否则会被当成文章。

## 二、企划文档：`content/plans/<企划ID>/`

每个子目录名 = 一个企划的 ID，例如：

```
content/plans/p-abc123/企划案-总览.md
content/plans/p-abc123/分镜-第一镜.md
```

企划 ID 可以在工作台企划详情里看到，或读 `server/data/db.json` 里的 `plans[].id`。
新建企划时若目录不存在，服务端会自动生成 `企划案-总览.md` 模板。
文档 front-matter：`title` / `order`。
