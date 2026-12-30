// logo, ikon, dan tampilan side bar
(() => {
  const LOGO = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjE1NiAxMDYyIDk3MiAxOTYiIHdpZHRoPSI0ODYiIGhlaWdodD0iOTgiPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDE2MSAxMDc4KSBzY2FsZSguNDU4KSB0cmFuc2xhdGUoLTQyOSAtMzcwKSI+PHBhdGggZmlsbD0iIzM4N2VmMCIgZD0iTTQzNCA0NzZRNDI5IDQzNiA0NjkgNDMxTDc1MyAzOTFRNzkzIDM4NiA3OTggNDI2TDgyNyA2MjhRODMyIDY2OCA3OTIgNjczTDUwOCA3MTNRNDY4IDcxOCA0NjMgNjc4WiIvPjxwYXRoIGZpbGw9IiMwYmIyZDIiIGQ9Ik00OTMgNDg4UTQ5OCA0NDggNTM4IDQ1M0w4MjIgNDg5UTg2MiA0OTQgODU3IDUzNEw4MzUgNzI4UTgzMCA3NjggNzkwIDc2M0w1MDYgNzI5UTQ2NiA3MjQgNDcxIDY4NFoiLz48cGF0aCBmaWxsPSJub25lIiBzdHJva2U9IiNmZmYiIHN0cm9rZS13aWR0aD0iNDQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgZD0iTTY2NSAzOTJWNjYyTTU4NCA1ODNsODEgODEgODItODEiLz48L2c+PHBhdGggZmlsbD0iIzBlYWRjZCIgZD0iTTQwMyAxMTM4UTQwNiAxMTE0IDQzMCAxMTExTDUyMCAxMDk5UTU0NCAxMDk2IDU0MSAxMTIwTDUzMiAxMTk4UTUyOSAxMjIyIDUwNSAxMjI1TDQxNSAxMjM3UTM5MSAxMjQwIDM5NCAxMjE2WiIvPjxwYXRoIGZpbGw9IiMxMTE4MmIiIGQ9Ik00ODcgMTEzMlYxMjA3SDQ3M1YxMTYyTDQ2MCAxMjA3SDQ0OEw0MzUgMTE2MlYxMjA3SDQyMVYxMTMySDQzOEw0NTQgMTE4NEw0NzAgMTEzMlpNNDk1IDExMzJRNDk1IDExMjcgNDk4IDExMjVRNTAwIDExMjIgNTA0IDExMjJRNTA4IDExMjIgNTEwIDExMjVRNTEyIDExMjcgNTEyIDExMzJRNTEyIDExMzYgNTEwIDExMzlRNTA4IDExNDEgNTA0IDExNDFRNTAwIDExNDEgNDk4IDExMzlRNDk1IDExMzYgNDk1IDExMzJaTTUxMSAxMTQ4VjEyMDdINDk3VjExNDhaIi8+PHBhdGggZmlsbD0iI2ZmZiIgc3Ryb2tlPSIjZmZmIiBzdHJva2Utd2lkdGg9IjIuNSIgZD0iTTYxMSAxMTcwUTYxMSAxMTgxIDYwNiAxMTkwUTYwMiAxMTk4IDU5NCAxMjAzUTU4NiAxMjA3IDU3NiAxMjA3SDU1NFYxMTMySDU3NlE1ODYgMTEzMiA1OTQgMTEzN1E2MDIgMTE0MSA2MDYgMTE1MFE2MTEgMTE1OCA2MTEgMTE3MFpNNTk5IDExNzBRNTk5IDExNTcgNTkzIDExNTBRNTg3IDExNDIgNTc2IDExNDJINTY1VjExOTdINTc2UTU4NyAxMTk3IDU5MyAxMTkwUTU5OSAxMTgzIDU5OSAxMTcwWk02MTggMTE3N1E2MTggMTE2OCA2MjEgMTE2MVE2MjUgMTE1NCA2MzEgMTE1MVE2MzcgMTE0NyA2NDQgMTE0N1E2NTIgMTE0NyA2NTggMTE1MVE2NjQgMTE1NCA2NjggMTE2MVE2NzEgMTE2OCA2NzEgMTE3N1E2NzEgMTE4NiA2NjcgMTE5M1E2NjQgMTIwMCA2NTggMTIwNFE2NTEgMTIwOCA2NDQgMTIwOFE2MzcgMTIwOCA2MzEgMTIwNFE2MjUgMTIwMCA2MjEgMTE5M1E2MTggMTE4NiA2MTggMTE3N1pNNjYwIDExNzdRNjYwIDExNzEgNjU4IDExNjZRNjU2IDExNjIgNjUyIDExNjBRNjQ4IDExNTcgNjQ0IDExNTdRNjQwIDExNTcgNjM2IDExNjBRNjMzIDExNjIgNjMxIDExNjZRNjI5IDExNzEgNjI5IDExNzdRNjI5IDExODcgNjMzIDExOTJRNjM3IDExOTcgNjQ0IDExOTdRNjQ4IDExOTcgNjUyIDExOTVRNjU1IDExOTMgNjU4IDExODhRNjYwIDExODQgNjYwIDExNzdaTTc1MiAxMTQ4IDczNiAxMjA3SDcyNEw3MTQgMTE2M0w3MDMgMTIwN0g2OTJMNjc2IDExNDhINjg3TDY5NyAxMTk1TDcwOSAxMTQ4SDcyMEw3MzAgMTE5NUw3NDEgMTE0OFpNODA4IDExNzJWMTIwN0g3OTdWMTE3NFE3OTcgMTE2NiA3OTMgMTE2MlE3OTAgMTE1NyA3ODQgMTE1N1E3NzggMTE1NyA3NzQgMTE2MlE3NzEgMTE2NiA3NzEgMTE3NFYxMjA3SDc2MFYxMTQ4SDc3MVYxMTU0UTc3MyAxMTUxIDc3NyAxMTQ5UTc4MiAxMTQ3IDc4NiAxMTQ3UTc5MiAxMTQ3IDc5NyAxMTUwUTgwMiAxMTUzIDgwNSAxMTU4UTgwOCAxMTY0IDgwOCAxMTcyWk04MzIgMTEyN1YxMjA3SDgyMVYxMTI3Wk04NDMgMTE3N1E4NDMgMTE2OCA4NDYgMTE2MVE4NTAgMTE1NCA4NTYgMTE1MVE4NjIgMTE0NyA4NjkgMTE0N1E4NzcgMTE0NyA4ODMgMTE1MVE4ODkgMTE1NCA4OTMgMTE2MVE4OTYgMTE2OCA4OTYgMTE3N1E4OTYgMTE4NiA4OTMgMTE5M1E4ODkgMTIwMCA4ODMgMTIwNFE4NzYgMTIwOCA4NjkgMTIwOFE4NjIgMTIwOCA4NTYgMTIwNFE4NTAgMTIwMCA4NDYgMTE5M1E4NDMgMTE4NiA4NDMgMTE3N1pNODg1IDExNzdRODg1IDExNzEgODgzIDExNjZRODgxIDExNjIgODc3IDExNjBRODczIDExNTcgODY5IDExNTdRODY1IDExNTcgODYyIDExNjBRODU4IDExNjIgODU2IDExNjZRODU0IDExNzEgODU0IDExNzdRODU0IDExODcgODU4IDExOTJRODYyIDExOTcgODY5IDExOTdRODczIDExOTcgODc3IDExOTVRODgwIDExOTMgODgzIDExODhRODg1IDExODQgODg1IDExNzdaTTkyOCAxMTQ3UTkzNCAxMTQ3IDkzOSAxMTQ5UTk0MyAxMTUyIDk0NiAxMTU2VjExNDhIOTU3VjEyMDdIOTQ2VjExOThROTQzIDEyMDIgOTM4IDEyMDVROTM0IDEyMDggOTI4IDEyMDhROTIxIDEyMDggOTE1IDEyMDRROTEwIDEyMDAgOTA2IDExOTNROTAzIDExODYgOTAzIDExNzdROTAzIDExNjggOTA2IDExNjFROTEwIDExNTQgOTE1IDExNTFROTIxIDExNDcgOTI4IDExNDdaTTkzMCAxMTU3UTkyNiAxMTU3IDkyMiAxMTYwUTkxOSAxMTYyIDkxNyAxMTY2UTkxNCAxMTcxIDkxNCAxMTc3UTkxNCAxMTgzIDkxNyAxMTg4UTkxOSAxMTkyIDkyMiAxMTk1UTkyNiAxMTk3IDkzMCAxMTk3UTkzNCAxMTk3IDkzOCAxMTk1UTk0MSAxMTkzIDk0NCAxMTg4UTk0NiAxMTgzIDk0NiAxMTc3UTk0NiAxMTcxIDk0NCAxMTY3UTk0MSAxMTYyIDkzOCAxMTYwUTkzNCAxMTU3IDkzMCAxMTU3Wk05OTIgMTE0N1E5OTcgMTE0NyAxMDAyIDExNDlRMTAwNyAxMTUyIDEwMTAgMTE1NlYxMTI3SDEwMjFWMTIwN0gxMDEwVjExOThRMTAwOCAxMjAyIDEwMDMgMTIwNVE5OTggMTIwOCA5OTIgMTIwOFE5ODUgMTIwOCA5ODAgMTIwNFE5NzQgMTIwMCA5NzEgMTE5M1E5NjcgMTE4NiA5NjcgMTE3N1E5NjcgMTE2OCA5NzEgMTE2MVE5NzQgMTE1NCA5ODAgMTE1MVE5ODUgMTE0NyA5OTIgMTE0N1pNOTk0IDExNTdROTkwIDExNTcgOTg3IDExNjBROTgzIDExNjIgOTgxIDExNjZROTc5IDExNzEgOTc5IDExNzdROTc5IDExODMgOTgxIDExODhROTgzIDExOTIgOTg3IDExOTVROTkwIDExOTcgOTk0IDExOTdROTk5IDExOTcgMTAwMiAxMTk1UTEwMDYgMTE5MyAxMDA4IDExODhRMTAxMCAxMTgzIDEwMTAgMTE3N1ExMDEwIDExNzEgMTAwOCAxMTY3UTEwMDYgMTE2MiAxMDAyIDExNjBROTk5IDExNTcgOTk0IDExNTdaTTEwODMgMTE4MkgxMDQzUTEwNDMgMTE4OSAxMDQ3IDExOTNRMTA1MiAxMTk4IDEwNTggMTE5OFExMDY2IDExOTggMTA3MCAxMTg5SDEwODJRMTA3OSAxMTk4IDEwNzMgMTIwM1ExMDY3IDEyMDggMTA1OCAxMjA4UTEwNTAgMTIwOCAxMDQ0IDEyMDRRMTAzOCAxMjAwIDEwMzUgMTE5M1ExMDMyIDExODYgMTAzMiAxMTc3UTEwMzIgMTE2OCAxMDM1IDExNjFRMTAzOCAxMTU0IDEwNDQgMTE1MVExMDUwIDExNDcgMTA1OCAxMTQ3UTEwNjUgMTE0NyAxMDcxIDExNTBRMTA3NyAxMTU0IDEwODAgMTE2MVExMDgzIDExNjcgMTA4MyAxMTc2UTEwODMgMTE3OSAxMDgzIDExODJaTTEwNzIgMTE3MlExMDcyIDExNjUgMTA2OCAxMTYxUTEwNjMgMTE1NyAxMDU3IDExNTdRMTA1MiAxMTU3IDEwNDggMTE2MVExMDQ0IDExNjUgMTA0MyAxMTcyWk0xMTIwIDExNDdWMTE1OUgxMTE3UTExMTEgMTE1OSAxMTA4IDExNjNRMTEwNSAxMTY3IDExMDUgMTE3NlYxMjA3SDEwOTRWMTE0OEgxMTA1VjExNTZRMTEwNyAxMTUyIDExMTEgMTE0OVExMTE1IDExNDcgMTEyMCAxMTQ3WiIvPjwvc3ZnPg==';
  const LOGO_LIGHT = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjE1NiAxMDYyIDk3MiAxOTYiIHdpZHRoPSI0ODYiIGhlaWdodD0iOTgiPjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDE2MSAxMDc4KSBzY2FsZSguNDU4KSB0cmFuc2xhdGUoLTQyOSAtMzcwKSI+PHBhdGggZmlsbD0iIzM4N2VmMCIgZD0iTTQzNCA0NzZRNDI5IDQzNiA0NjkgNDMxTDc1MyAzOTFRNzkzIDM4NiA3OTggNDI2TDgyNyA2MjhRODMyIDY2OCA3OTIgNjczTDUwOCA3MTNRNDY4IDcxOCA0NjMgNjc4WiIvPjxwYXRoIGZpbGw9IiMwYmIyZDIiIGQ9Ik00OTMgNDg4UTQ5OCA0NDggNTM4IDQ1M0w4MjIgNDg5UTg2MiA0OTQgODU3IDUzNEw4MzUgNzI4UTgzMCA3NjggNzkwIDc2M0w1MDYgNzI5UTQ2NiA3MjQgNDcxIDY4NFoiLz48cGF0aCBmaWxsPSJub25lIiBzdHJva2U9IiMxMTE4MmIiIHN0cm9rZS13aWR0aD0iNDQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIgZD0iTTY2NSAzOTJWNjYyTTU4NCA1ODNsODEgODEgODItODEiLz48L2c+PHBhdGggZmlsbD0iIzI4NjBlYiIgZD0iTTQwMyAxMTM4UTQwNiAxMTE0IDQzMCAxMTExTDUyMCAxMDk5UTU0NCAxMDk2IDU0MSAxMTIwTDUzMiAxMTk4UTUyOSAxMjIyIDUwNSAxMjI1TDQxNSAxMjM3UTM5MSAxMjQwIDM5NCAxMjE2WiIvPjxwYXRoIGZpbGw9IiNmZmYiIGQ9Ik00ODcgMTEzMlYxMjA3SDQ3M1YxMTYyTDQ2MCAxMjA3SDQ0OEw0MzUgMTE2MlYxMjA3SDQyMVYxMTMySDQzOEw0NTQgMTE4NEw0NzAgMTEzMlpNNDk1IDExMzJRNDk1IDExMjcgNDk4IDExMjVRNTAwIDExMjIgNTA0IDExMjJRNTA4IDExMjIgNTEwIDExMjVRNTEyIDExMjcgNTEyIDExMzJRNTEyIDExMzYgNTEwIDExMzlRNTA4IDExNDEgNTA0IDExNDFRNTAwIDExNDEgNDk4IDExMzlRNDk1IDExMzYgNDk1IDExMzJaTTUxMSAxMTQ4VjEyMDdINDk3VjExNDhaIi8+PHBhdGggZmlsbD0iIzExMTgyYiIgc3Ryb2tlPSIjMTExODJiIiBzdHJva2Utd2lkdGg9IjIuNSIgZD0iTTYxMSAxMTcwUTYxMSAxMTgxIDYwNiAxMTkwUTYwMiAxMTk4IDU5NCAxMjAzUTU4NiAxMjA3IDU3NiAxMjA3SDU1NFYxMTMySDU3NlE1ODYgMTEzMiA1OTQgMTEzN1E2MDIgMTE0MSA2MDYgMTE1MFE2MTEgMTE1OCA2MTEgMTE3MFpNNTk5IDExNzBRNTk5IDExNTcgNTkzIDExNTBRNTg3IDExNDIgNTc2IDExNDJINTY1VjExOTdINTc2UTU4NyAxMTk3IDU5MyAxMTkwUTU5OSAxMTgzIDU5OSAxMTcwWk02MTggMTE3N1E2MTggMTE2OCA2MjEgMTE2MVE2MjUgMTE1NCA2MzEgMTE1MVE2MzcgMTE0NyA2NDQgMTE0N1E2NTIgMTE0NyA2NTggMTE1MVE2NjQgMTE1NCA2NjggMTE2MVE2NzEgMTE2OCA2NzEgMTE3N1E2NzEgMTE4NiA2NjcgMTE5M1E2NjQgMTIwMCA2NTggMTIwNFE2NTEgMTIwOCA2NDQgMTIwOFE2MzcgMTIwOCA2MzEgMTIwNFE2MjUgMTIwMCA2MjEgMTE5M1E2MTggMTE4NiA2MTggMTE3N1pNNjYwIDExNzdRNjYwIDExNzEgNjU4IDExNjZRNjU2IDExNjIgNjUyIDExNjBRNjQ4IDExNTcgNjQ0IDExNTdRNjQwIDExNTcgNjM2IDExNjBRNjMzIDExNjIgNjMxIDExNjZRNjI5IDExNzEgNjI5IDExNzdRNjI5IDExODcgNjMzIDExOTJRNjM3IDExOTcgNjQ0IDExOTdRNjQ4IDExOTcgNjUyIDExOTVRNjU1IDExOTMgNjU4IDExODhRNjYwIDExODQgNjYwIDExNzdaTTc1MiAxMTQ4IDczNiAxMjA3SDcyNEw3MTQgMTE2M0w3MDMgMTIwN0g2OTJMNjc2IDExNDhINjg3TDY5NyAxMTk1TDcwOSAxMTQ4SDcyMEw3MzAgMTE5NUw3NDEgMTE0OFpNODA4IDExNzJWMTIwN0g3OTdWMTE3NFE3OTcgMTE2NiA3OTMgMTE2MlE3OTAgMTE1NyA3ODQgMTE1N1E3NzggMTE1NyA3NzQgMTE2MlE3NzEgMTE2NiA3NzEgMTE3NFYxMjA3SDc2MFYxMTQ4SDc3MVYxMTU0UTc3MyAxMTUxIDc3NyAxMTQ5UTc4MiAxMTQ3IDc4NiAxMTQ3UTc5MiAxMTQ3IDc5NyAxMTUwUTgwMiAxMTUzIDgwNSAxMTU4UTgwOCAxMTY0IDgwOCAxMTcyWk04MzIgMTEyN1YxMjA3SDgyMVYxMTI3Wk04NDMgMTE3N1E4NDMgMTE2OCA4NDYgMTE2MVE4NTAgMTE1NCA4NTYgMTE1MVE4NjIgMTE0NyA4NjkgMTE0N1E4NzcgMTE0NyA4ODMgMTE1MVE4ODkgMTE1NCA4OTMgMTE2MVE4OTYgMTE2OCA4OTYgMTE3N1E4OTYgMTE4NiA4OTMgMTE5M1E4ODkgMTIwMCA4ODMgMTIwNFE4NzYgMTIwOCA4NjkgMTIwOFE4NjIgMTIwOCA4NTYgMTIwNFE4NTAgMTIwMCA4NDYgMTE5M1E4NDMgMTE4NiA4NDMgMTE3N1pNODg1IDExNzdRODg1IDExNzEgODgzIDExNjZRODgxIDExNjIgODc3IDExNjBRODczIDExNTcgODY5IDExNTdRODY1IDExNTcgODYyIDExNjBRODU4IDExNjIgODU2IDExNjZRODU0IDExNzEgODU0IDExNzdRODU0IDExODcgODU4IDExOTJRODYyIDExOTcgODY5IDExOTdRODczIDExOTcgODc3IDExOTVRODgwIDExOTMgODgzIDExODhRODg1IDExODQgODg1IDExNzdaTTkyOCAxMTQ3UTkzNCAxMTQ3IDkzOSAxMTQ5UTk0MyAxMTUyIDk0NiAxMTU2VjExNDhIOTU3VjEyMDdIOTQ2VjExOThROTQzIDEyMDIgOTM4IDEyMDVROTM0IDEyMDggOTI4IDEyMDhROTIxIDEyMDggOTE1IDEyMDRROTEwIDEyMDAgOTA2IDExOTNROTAzIDExODYgOTAzIDExNzdROTAzIDExNjggOTA2IDExNjFROTEwIDExNTQgOTE1IDExNTFROTIxIDExNDcgOTI4IDExNDdaTTkzMCAxMTU3UTkyNiAxMTU3IDkyMiAxMTYwUTkxOSAxMTYyIDkxNyAxMTY2UTkxNCAxMTcxIDkxNCAxMTc3UTkxNCAxMTgzIDkxNyAxMTg4UTkxOSAxMTkyIDkyMiAxMTk1UTkyNiAxMTk3IDkzMCAxMTk3UTkzNCAxMTk3IDkzOCAxMTk1UTk0MSAxMTkzIDk0NCAxMTg4UTk0NiAxMTgzIDk0NiAxMTc3UTk0NiAxMTcxIDk0NCAxMTY3UTk0MSAxMTYyIDkzOCAxMTYwUTkzNCAxMTU3IDkzMCAxMTU3Wk05OTIgMTE0N1E5OTcgMTE0NyAxMDAyIDExNDlRMTAwNyAxMTUyIDEwMTAgMTE1NlYxMTI3SDEwMjFWMTIwN0gxMDEwVjExOThRMTAwOCAxMjAyIDEwMDMgMTIwNVE5OTggMTIwOCA5OTIgMTIwOFE5ODUgMTIwOCA5ODAgMTIwNFE5NzQgMTIwMCA5NzEgMTE5M1E5NjcgMTE4NiA5NjcgMTE3N1E5NjcgMTE2OCA5NzEgMTE2MVE5NzQgMTE1NCA5ODAgMTE1MVE5ODUgMTE0NyA5OTIgMTE0N1pNOTk0IDExNTdROTkwIDExNTcgOTg3IDExNjBROTgzIDExNjIgOTgxIDExNjZROTc5IDExNzEgOTc5IDExNzdROTc5IDExODMgOTgxIDExODhROTgzIDExOTIgOTg3IDExOTVROTkwIDExOTcgOTk0IDExOTdROTk5IDExOTcgMTAwMiAxMTk1UTEwMDYgMTE5MyAxMDA4IDExODhRMTAxMCAxMTgzIDEwMTAgMTE3N1ExMDEwIDExNzEgMTAwOCAxMTY3UTEwMDYgMTE2MiAxMDAyIDExNjBROTk5IDExNTcgOTk0IDExNTdaTTEwODMgMTE4MkgxMDQzUTEwNDMgMTE4OSAxMDQ3IDExOTNRMTA1MiAxMTk4IDEwNTggMTE5OFExMDY2IDExOTggMTA3MCAxMTg5SDEwODJRMTA3OSAxMTk4IDEwNzMgMTIwM1ExMDY3IDEyMDggMTA1OCAxMjA4UTEwNTAgMTIwOCAxMDQ0IDEyMDRRMTAzOCAxMjAwIDEwMzUgMTE5M1ExMDMyIDExODYgMTAzMiAxMTc3UTEwMzIgMTE2OCAxMDM1IDExNjFRMTAzOCAxMTU0IDEwNDQgMTE1MVExMDUwIDExNDcgMTA1OCAxMTQ3UTEwNjUgMTE0NyAxMDcxIDExNTBRMTA3NyAxMTU0IDEwODAgMTE2MVExMDgzIDExNjcgMTA4MyAxMTc2UTEwODMgMTE3OSAxMDgzIDExODJaTTEwNzIgMTE3MlExMDcyIDExNjUgMTA2OCAxMTYxUTEwNjMgMTE1NyAxMDU3IDExNTdRMTA1MiAxMTU3IDEwNDggMTE2MVExMDQ0IDExNjUgMTA0MyAxMTcyWk0xMTIwIDExNDdWMTE1OUgxMTE3UTExMTEgMTE1OSAxMTA4IDExNjNRMTEwNSAxMTY3IDExMDUgMTE3NlYxMjA3SDEwOTRWMTE0OEgxMTA1VjExNTZRMTEwNyAxMTUyIDExMTEgMTE0OVExMTE1IDExNDcgMTEyMCAxMTQ3WiIvPjwvc3ZnPg==';

  // ikon garis (SVG) menggantikan emoji
  const ICONS = {
    film: '<rect x="2" y="4" width="14" height="16" rx="2"/><path d="m16 10 6-4v12l-6-4"/>',
    music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    wake: '<path d="M6 5l6 6 6-6"/><path d="M6 11l6 6 6-6"/><path d="M5 21h14"/>',
    checks: '<path d="M2 13l5 5L18 7"/><path d="M12 17l1 1L23 7"/>',
    sortnum: '<path d="M4 4v16M1 17l3 3 3-3"/><path d="M12 5h2v5M12 10h4"/><path d="M12 15a2 2 0 0 1 4 0c0 2-4 3-4 5h4"/>',
    chevL: '<path d="m15 18-6-6 6-6"/>', chevR: '<path d="m9 18 6-6-6-6"/>',
    swap: '<path d="m21 16-4 4-4-4"/><path d="M17 20V4"/><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/>',
    merge: '<path d="m8 6 4-4 4 4"/><path d="M12 2v10.3a4 4 0 0 1-1.172 2.872L4 22"/><path d="m20 22-5-5"/>',
    rows: '<rect x="3" y="4" width="18" height="7" rx="1"/><rect x="3" y="13" width="18" height="7" rx="1"/>',
    cols: '<rect x="4" y="3" width="7" height="18" rx="1"/><rect x="13" y="3" width="7" height="18" rx="1"/>',
    split: '<path d="M16 3h5v5"/><path d="M8 3H3v5"/><path d="M12 22v-8.3a4 4 0 0 0-1.172-2.872L3 3"/><path d="m15 9 6-6"/>',
    redo: '<path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3l3 2.7"/>',
    undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    min: '<path d="M5 12h14"/>', plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    pdf: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><path d="M14 2v6h6"/><path d="M16 13H8"/><path d="M16 17H8"/><path d="M10 9H8"/>',
    image: '<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
    archive: '<rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
    book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
    long: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M10 7h4"/><path d="M10 12h4"/><path d="M10 17h4"/>',
    folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
    sliders: '<line x1="4" x2="4" y1="21" y2="14"/><line x1="4" x2="4" y1="10" y2="3"/><line x1="12" x2="12" y1="21" y2="12"/><line x1="12" x2="12" y1="8" y2="3"/><line x1="20" x2="20" y1="21" y2="16"/><line x1="20" x2="20" y1="12" y2="3"/><line x1="2" x2="6" y1="14" y2="14"/><line x1="10" x2="14" y1="8" y2="8"/><line x1="18" x2="22" y1="16" y2="16"/>',
    pencil: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
    crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>',
    rotl: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    rotr: '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
    layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
    scroll: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>',
    stop: '<rect x="5" y="5" width="14" height="14" rx="2"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>',
    pick: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="m9 12 2 2 4-4"/>'
  };
  const CHEV_D = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%239aa4ba' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")";
  const CHEV_L = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%235a6579' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")";
  const CSS = `
    :host{all:initial}
    .panel{color-scheme:dark;--bg:#11182b;--card:#1a2236;--line:#2f3c4f;--fg:#f4f7fb;--mut:#9fabc0;--pri:#0eadcd;--onpri:#08101f;--tint:rgba(14,173,205,.35);--ok:#22c55e;--warn:#f59e0b;--err:#f87171;--inp:#0c1221;--soft:#232c42;--chev:${CHEV_D}}
    .panel.light{color-scheme:light;--bg:#f5f7fc;--card:#ffffff;--line:#dbe2f0;--fg:#11182b;--mut:#56627a;--pri:#2860eb;--onpri:#ffffff;--tint:rgba(40,96,235,.3);--inp:#ffffff;--soft:#e9eef9;--chev:${CHEV_L}}
    select option{background:var(--inp);color:var(--fg)}
    input[type=checkbox],input[type=range]{accent-color:var(--pri)}
    *{box-sizing:border-box;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
    .ic{flex:none;display:block}
    .panel{width:360px;height:100vh;background:var(--bg);color:var(--fg);border-left:1px solid var(--line);display:flex;flex-direction:column;font-size:13px;line-height:1.35;box-shadow:-10px 0 34px rgba(0,0,0,.35)}
    .panel.left{border-left:0;border-right:1px solid var(--line);box-shadow:10px 0 34px rgba(0,0,0,.35)}
    .panel.wide{width:640px}
    .panel.mini{height:auto;width:230px;border-radius:0 0 0 14px}
    .panel.mini .tabs,.panel.mini .pane,.panel.mini .dock{display:none}
    button,select,input,summary{font:inherit;color:inherit}
    button{display:inline-flex;align-items:center;justify-content:center;gap:8px;background:var(--soft);border:1px solid var(--line);border-radius:10px;padding:0 10px;height:32px;cursor:pointer;white-space:nowrap}
    button:hover{filter:brightness(1.12)}
    button.primary{background:var(--pri);border-color:var(--pri);color:var(--onpri);font-weight:600}
    button.primary:hover{filter:brightness(1.08)}
    button.on{background:#14532d;border-color:var(--ok);color:#fff}
    button.ghost{background:transparent;border-color:transparent}
    button.ghost:hover{background:var(--soft)}
    button.sq{width:30px;padding:0}
    button.small{height:28px;padding:0 10px;font-size:12px}
    button:disabled{opacity:.45;cursor:default;filter:none}
    header{display:flex;align-items:center;gap:4px;padding:6px 10px;border-bottom:1px solid var(--line);background:var(--card)}
    header .logo{height:30px;width:auto;display:block}
    header .sp{flex:1}
    .tabs{display:grid;grid-template-columns:1fr 1fr;background:var(--card);border-bottom:1px solid var(--line)}
    .tabs button{border:0;border-radius:0;background:transparent;height:36px;border-bottom:2px solid transparent;font-weight:600;color:var(--mut)}
    .tabs button.act{color:var(--fg);border-bottom-color:var(--pri)}
    *{scrollbar-width:thin;scrollbar-color:rgba(128,128,128,.45) transparent}
    @supports not (scrollbar-color:auto){::-webkit-scrollbar{width:8px;height:8px}::-webkit-scrollbar-track{background:transparent}::-webkit-scrollbar-thumb{background:rgba(128,128,128,.45);border-radius:8px}::-webkit-scrollbar-button{display:none}}
    .pane{flex:1;overflow:auto;padding:10px;display:none;flex-direction:column;gap:10px}
    .pane.show{display:flex}
    .pane>*{flex:none}
    .muted{color:var(--mut);font-size:13px}
    .card2{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:8px}
    .card2>h4{margin:0;font-size:14px;display:flex;align-items:center;gap:8px}
    .g2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .g2>*{min-width:0}
    .g3{display:grid;grid-template-columns:1fr auto 1fr;gap:10px;align-items:center}
    .seg{display:grid;grid-template-columns:1fr 1fr;gap:6px;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:5px}
    .seg button{height:30px;background:transparent;border-color:transparent;font-weight:600;color:var(--mut)}
    .seg button.act{background:var(--pri);color:var(--onpri)}
    select,input[type=text],input[type=number]{background-color:var(--inp);color:var(--fg);border:1px solid var(--line);border-radius:10px;padding:0 12px;width:100%;height:32px}
    select{appearance:none;-webkit-appearance:none;background-image:var(--chev);background-repeat:no-repeat;background-position:right 14px center;padding-right:40px;cursor:pointer}
    input[type=range]{width:100%}
    label.f{display:flex;flex-direction:column;gap:6px;font-size:13px;color:var(--mut);min-width:0}
    .chk{display:flex;gap:10px;align-items:flex-start;font-size:13px;cursor:pointer}
    .chk input{margin-top:3px;flex:none}
    .chk small{display:block;color:var(--mut)}
    details{border:1px solid var(--line);border-radius:14px;padding:4px 14px;background:var(--card)}
    summary{cursor:pointer;font-weight:600;height:30px;display:flex;align-items:center;list-style:none}
    summary::-webkit-details-marker{display:none}
    summary::after{content:'';margin-left:auto;width:16px;height:16px;background:var(--chev) center/16px no-repeat;transition:transform .15s}
    details[open]>summary::after{transform:rotate(180deg)}
    details .in{display:flex;flex-direction:column;gap:12px;padding:4px 0 14px}
    .grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;user-select:none}
    .panel.wide .grid{grid-template-columns:repeat(3,1fr)}
    .card{position:relative;border:2px solid var(--line);border-radius:12px;overflow:hidden;background:var(--inp);cursor:pointer;aspect-ratio:3/4}
    .card:hover{border-color:#6b7690}
    .card.sel{border-color:var(--pri);box-shadow:0 0 0 2px var(--tint)}
    .card img{width:100%;height:100%;object-fit:contain;display:block;pointer-events:none}
    .card .dim{position:absolute;right:0;bottom:0;background:rgba(0,0,0,.72);color:#fff;font-size:11px;padding:2px 8px;border-radius:8px 0 0 0}
    .card .num{position:absolute;top:6px;right:6px;background:rgba(0,0,0,.78);color:#fff;border-radius:8px;font-size:12px;font-weight:700;padding:1px 8px}
    .card .ed{position:absolute;bottom:6px;left:6px;height:28px;padding:0 10px;gap:6px;font-size:12px;border-radius:9px;background:rgba(0,0,0,.8);border-color:transparent;color:#fff}
    .card.edited .ed{background:#b45309}
    .badge{position:absolute;top:6px;left:6px;background:var(--pri);color:var(--onpri);border-radius:999px;min-width:24px;height:24px;display:none;align-items:center;justify-content:center;font-size:12px;font-weight:700;padding:0 7px}
    .card.sel .badge{display:flex}
    .empty{padding:26px 12px;text-align:center;color:var(--mut)}
    .pathbox{white-space:pre-line;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12.5px;background:var(--inp);border:1px dashed var(--line);border-radius:10px;padding:10px 12px;word-break:break-all}
    .dock{border-top:1px solid var(--line);background:var(--card);padding:8px 10px;display:flex;flex-direction:column;gap:6px}
    .dockrow{display:flex;gap:8px}.dockrow select{flex:0 0 172px;padding:0 22px 0 9px;background-position:right 6px center;font-size:12.5px}.dockrow .primary{flex:1;min-width:0;padding:0 4px;gap:6px;font-size:12px}.dockrow button{height:32px}.dockrow #listBtn{width:36px;padding:0;flex:none;margin-left:auto}
    #listBtn.act{border-color:var(--pri);color:var(--pri)}
    .vthumb{width:100%;aspect-ratio:16/9;object-fit:contain;background:#000;border-radius:8px;display:block}
    .vcard{position:relative;cursor:pointer}.dockrow.ctlrow button{flex:1}.ctlrow #cancel[style*="none"],.ctlrow #cancel[style*="none"]+#pauseBtn{display:none!important}.ctlrow:has(#cancel[style*="none"]){display:none}.vcard .pick{position:absolute;top:16px;left:16px;width:20px;height:20px;z-index:2}.vcard.sel{border-color:var(--pri)}.vtitle{font-weight:600;font-size:12.5px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
    .job{height:6px;background:var(--soft);border-radius:4px;overflow:hidden;margin-top:4px}.job i{display:block;height:100%;background:var(--pri)}
    .chips button.on{background:var(--pri);border-color:var(--pri);color:var(--onpri)}
    .vrow{display:flex;gap:8px}.vrow select{flex:1;min-width:0}.vrow button{flex:none}
    .chips{display:flex;flex-wrap:wrap;gap:6px}.chips button{height:24px;padding:0 8px;font-size:11.5px;border-radius:7px}
    .hr{padding:6px 0;border-bottom:1px solid var(--line);word-break:break-word}.hr small{display:block;color:var(--mut)}
    textarea{width:100%;min-height:60px;background:var(--inp);color:var(--fg);border:1px solid var(--line);border-radius:10px;padding:8px;font:inherit}
    .bar{height:7px;background:var(--soft);border-radius:5px;overflow:hidden;display:none}
    .bar div{height:100%;width:0;background:var(--pri);transition:width .15s}
    .msg{font-size:13px;word-break:break-word}
    .msg:empty{display:none}
    .msg.err{color:var(--err)}.msg.ok{color:var(--ok)}.msg.warn{color:var(--warn)}
    .stat{font-size:13px;font-weight:700}
    .g4{display:grid;grid-template-columns:1fr 1fr;gap:10px}
    #tags{position:fixed;left:0;top:0;width:0;height:0}
    .tag{position:fixed;background:#2860eb;color:#fff;font-size:13px;font-weight:700;padding:2px 9px;border-radius:9px;pointer-events:none}
    .modal{position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.78);display:none;align-items:center;justify-content:center;padding:12px}
    .mbox{background:var(--bg);color:var(--fg);border:1px solid var(--line);border-radius:14px;width:min(1180px,97vw);height:auto;max-height:97vh;display:flex;flex-direction:column;box-shadow:none}
    .mhead{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-bottom:1px solid var(--line);gap:10px}
    .mmain{display:flex;gap:14px;padding:12px;overflow:auto}
    .stagewrap{flex:1;background:var(--inp);border:1px solid var(--line);border-radius:10px;padding:8px;display:flex;align-items:center;justify-content:center;min-width:280px;overflow:auto}
    .stage{position:relative;touch-action:none;user-select:none;cursor:crosshair}
    .stage canvas{display:block}
    #cropbox{position:absolute;border:2px solid #fff;box-shadow:0 0 0 9999px rgba(0,0,0,.6);cursor:move;display:none}
    #cropbox i{position:absolute;width:15px;height:15px;background:var(--pri);border:2px solid #fff;border-radius:4px}
    .side{width:270px;flex:none;display:flex;flex-direction:column;gap:12px}
    .hintbox{background:var(--soft);border:1px solid var(--line);border-radius:12px;padding:10px 12px;font-size:13px}
    input[type=number]{-moz-appearance:textfield}
    input[type=number]::-webkit-inner-spin-button,input[type=number]::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}
    #gGrid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .gc{position:relative;min-height:150px;border:2px solid var(--line);border-radius:8px;overflow:hidden;cursor:pointer}
    .gc.on{border-color:var(--pri);box-shadow:0 0 0 2px var(--pri)}.gc img{width:100%;display:block}.gc b{position:absolute;top:4px;right:4px;background:#000b;color:#fff;border-radius:6px;padding:1px 7px}
    .mg{width:100%;height:100%;display:flex;align-items:center;justify-content:center}
    .mgi{max-width:100%;max-height:100%;display:flex}.mgi.v{flex-direction:column}
    .card .mgi img,.gc .mgi img{object-fit:fill;min-width:0;min-height:0;pointer-events:none}
    .mgi.v img{width:100%;height:auto}.mgi.h img{height:100%;width:auto}
    .mgb{position:absolute;bottom:6px;left:6px;display:flex;gap:6px;z-index:2}
    .mgb button{height:28px;width:30px;padding:0;border-radius:9px;background:rgba(0,0,0,.8);border-color:transparent;color:#fff}
    .card{position:relative;isolation:isolate}
    .gc{isolation:isolate}
    #edMode,#eraseDir{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    #edMode button,#eraseDir button,#eraseBox .g2 button{width:100%;height:36px;margin:0;padding:0 6px;justify-content:center;text-align:center}
    #ex:disabled,#ey:disabled,#ew:disabled,#eh:disabled{opacity:.45}
    #cropbox.er-h,#cropbox.er-v{box-shadow:none!important;background:rgba(239,68,68,.45);border-color:#ef4444!important}
    #cropbox.er-h i:not([data-h="n"]):not([data-h="s"]),#cropbox.er-v i:not([data-h="w"]):not([data-h="e"]){display:none}
    .card .ed,.card .badge,.card .num,.card .dim,.gc .ed,.gc .dim,.gc b{z-index:2}
    .gc .dim{position:absolute;right:0;bottom:0;background:rgba(0,0,0,.72);color:#fff;font-size:11px;padding:2px 8px;border-radius:8px 0 0 0}
    .gc .ord{position:absolute;top:4px;left:4px;z-index:2;background:var(--pri);color:var(--onpri);border-radius:999px;min-width:24px;height:24px;display:flex;align-items:center;justify-content:center;font:700 12px system-ui,sans-serif;padding:0 7px}
    .gc .ord:empty{display:none}
    .gc .dim:empty{display:none}.gc .ed{bottom:22px!important}.gc .mgb{bottom:22px}
    .tbar{display:flex;gap:5px}.tbar button.tb{flex:1;min-width:0;padding:0;height:32px}
    .gc .ed{position:absolute;bottom:6px;left:6px;height:28px;padding:0 10px;gap:6px;font-size:12px;border-radius:9px;background:rgba(0,0,0,.8);border-color:transparent;color:#fff}
    .card.edited .ed,.gc.edited .ed,.edited .mgb [data-e]{background:#b45309}
    .card .mgb{bottom:22px;gap:4px}.card .ed{bottom:22px}.gc .mgb{gap:4px}
    .mgb button{width:28px}
    .why{position:absolute;left:6px;right:6px;top:34px;font-size:11px;line-height:1.3;color:#fff;background:rgba(127,29,29,.92);border-radius:6px;padding:4px 6px;word-break:break-word;z-index:1}
    .evw{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:var(--inp);pointer-events:none;z-index:1}
    .card img.evw,.gc img.evw{width:100%;height:100%;object-fit:contain}
    .mj{position:absolute;top:50%;width:26px;height:26px;margin-top:-13px;border-radius:50%;border:0;background:rgba(0,0,0,.6);color:#fff;display:grid;place-items:center;cursor:pointer;padding:0;opacity:.7;z-index:3}
    .mj:hover{opacity:1;background:#2860eb}.mj.l{left:4px}.mj.r{right:4px}
    .rng{display:grid;grid-template-columns:1fr 64px auto 64px;gap:6px;align-items:center}
    #dlList{max-height:240px;overflow:auto;font-size:12px}
    .dlr{display:grid;grid-template-columns:36px 58px 1fr;gap:6px;padding:4px 0;border-bottom:1px solid var(--line);word-break:break-all}
    .dlr.gagal{color:var(--err)}.dlr.selesai b{color:var(--ok)}
    .pills{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
    .pills button{height:34px;padding:0}
    .pills button.act{background:var(--pri);border-color:var(--pri);color:var(--onpri)}
    #paneS .g2{align-items:end}
    #paneS .g2 select{padding:0 26px 0 10px;background-position:right 8px center}
    #paneS .g2 input{padding:0 10px}
  `;
  window.__miStyle = { LOGO, LOGO_LIGHT, ICONS, CSS };
})();
