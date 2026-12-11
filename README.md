# Borchers 样品申请交互 Demo

**在线演示：[打开 Demo](https://leo131496.github.io/borchers_sample/)**

打开后直接进入手机审批页面；右上角可切换“手机端”和“管理后台”。

- [销售审批单](https://leo131496.github.io/borchers_sample/#/client/sales-review?role=R&staff_id=1)
- [审核人审批单](https://leo131496.github.io/borchers_sample/#/client/reviewer-list?role=A&staff_id=2)
- [管理后台](https://leo131496.github.io/borchers_sample/#/admin/products)
- [销售样品申请](https://leo131496.github.io/borchers_sample/#/staffApply)
- [经销商样品申请](https://leo131496.github.io/borchers_sample/#/franchiserApply)

## 演示内容

包含样品申请、销售初审、A/B 审核、备注、Spark No. 校验、样品与库存管理、分批发货及 Excel 导入导出。手机页面在手机宽度窗口内滚动。

有 Spark No. 的申请按 R → A 流转；无编号的申请按 R → B → A 流转。Spark No. 选填，填写时须为大写 `OP-` 后接 9 位数字。

当前发布为已核对的 revision 11。后台顶部提供“手机端演示”“销售样品申请”“经销商样品申请”三个入口。申请备注、角色独立列表、编号格式校验及手机演示布局为已确认的演示定制。

## 销售与经销商申请

两个入口分别显示独立的申请导入页面。登录框已填写演示身份：销售为 `BYG03 / 13900000001`，经销商为 `DL001 / 13800000001`。点击“获取演示验证码”，填写 `123456` 后登录。

在“导入”菜单下载对应模板，在第一个工作表填写后上传 Excel。新模板共 15 列，“备注”紧跟“申请数量”，另附“填写说明”工作表；同时兼容原 14 列模板及备注位于末尾的旧 15 列模板。

申请列表和修改表单均已增加备注。修改弹窗中的 Spark No. 输入框与其他字段对齐；手机端提示自动换行。Spark No. 字段旁使用蓝色图标提示格式；错误编号会标记为校验失败，修正保存后重新校验。销售与经销商按申请来源及登录代码分别查看记录。

## 数据说明

这是使用虚构数据的交互演示，不会提交真实订单、发送短信或安排真实发货。修改仅保存在当前浏览器；不同客户、设备和浏览器的数据相互独立。

后台和角色选择用于展示操作过程，不提供生产系统的账号认证。

## 发布与维护

本仓库为纯静态页面，GitHub Pages 从 `main` 分支根目录发布，无需安装依赖或运行构建。更新文件并提交后自动重新发布。

可下载仓库后打开 `index.html` 离线演示。Excel 功能使用 SheetJS CE 0.20.3，其许可见 `vendor/LICENSE-SheetJS`。
