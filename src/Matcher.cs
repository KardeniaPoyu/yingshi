using System;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Collections.Generic;
using System.Globalization;

namespace Yingshi {
    internal sealed class Cue {
        public string id {get;set;}
        public string when {get;set;}
        public string anchor {get;set;}
        public string[] aliases {get;set;}
        public string[] excluded {get;set;}
    }
    internal sealed class Decision {
        public string id {get;set;}
        public string state {get;set;}
        public string evidence {get;set;}
        public string why {get;set;}
        public double similarity {get;set;}
        public double? entailment {get;set;}
        public double? contradiction {get;set;}
        public string via {get;set;}
        public bool recheck {get;set;}
        internal double weight;
        internal int position;
    }
    internal sealed class Matcher {
        readonly Models ai;
        public Matcher(Models m) { ai=m; }
        static Regex R(string p) => new Regex(p,RegexOptions.CultureInvariant|RegexOptions.IgnoreCase|RegexOptions.Compiled,TimeSpan.FromMilliseconds(1000));
        static readonly Regex spaces=R(@"(?<=[\u3400-\u9fff])\s+(?=[\u3400-\u9fff])");
        static readonly Regex nonWord=R(@"[\s\p{P}\p{S}]+");
        static readonly Regex ends=R(@"(?<=[。；;？！!?…])(?!(?:[”’」』])|[!！?？])|(?<=[”’」』])(?=\s|$)|\r?\n+");
        static readonly Regex filler=R(@"已经|刚刚|刚才|目前|现已|正式|终于|顺利|已经|[了啦哟哦嗯哈啊的已]");
        static readonly Regex positiveIdioms=R(@"没(?:有)?(?:什么|任何)?问题|没(?:有)?异议|不用再改|无需修改|不必修改|不需要改|没有意见|没意见|不再修改|没毛病|无异议|没错|没啥问题|别忘了|不要忘记|不必等|不负众望|退回原(?:路|账户|支付)|(?:款项|钱|款)已?退回|原路退回|没有(?:再|任何)?改动|不用改|不需要再改|不用修改");
        static readonly Regex negative=R(@"没(?:货|钱|空|票|办|处理|交|给|修|上线|上架|发布|出去|成功)|无货|售完|中止|中断|卡在|暂停|无法|并非|拒绝|驳回|被拒|退回|取消|撤销|撤回|失效|作废|失败|流产|无效|缺席|推迟|延期|暂缓|有(?:些|点|个)?问题|不(?:会|可|行|能|同意|来|允许|批|去|合适|通过|满意|想|要|是|确认|方便|到|用|再|给|够|符合|太|对|及格|下雨|需要|接受|成功|合格|参加|走|去|降|全|齐|算|做|发|好|签|付|开|上线|批准|提供|回|能)|未(?:能|完成|收到|通过|到|确定|签|确认|发|同意|审|见|回|交|开|批|支付|结|履行|准备|出|提交|定|付款|解决|获|落地|有|处理|回复|生效|交付|寄|买|发布)|没(?:有|能|来|去|收|付|回|到|看|审|确认|签|定|完|过|发|通|给|下|改|拿|做|开|好|批准|批|结|出|收到|同意|赶上|决定|寄|买|发布)|不到|不了|别(?:再|急|发|确认|签|做|来)|\b(?:failed|cancelled|rejected|not|never|pending|hasn['’]t)\b");
        static readonly Regex uncertain=R(@"[?？]|[吗么嘛](?:[。！!]|$)|是否|有没有|能不能|行不行|会不会|可不可以|何时|什么时候|几时|什么时候|啥时候|哪天|怎么还|是不是|了没(?:[呀啊呢。！!]|$)|好了没|请问|可否|确定没|对不对|哪一?位|谁来");
        static readonly Regex pending=R(@"如果|要是|假如|一旦|等到|等.{0,25}(?:后再|后就|后提醒|才|以后)|等(?:待)?(?:签字|签署|盖章|回信|付款|反馈|审核|批复|验收|通过|到账|批准|回复|审批|确认|结果)|等.{0,18}(?:签好|通过|确认|到账|完成|好了|到货|回来|回复|到达)(?:[了再后就，,]|$)|.{1,12}(?:通过|确认|签好|到账|到达|收到|批准|到货|完成)后(?:再|就|请|提醒|通知|[，,])|提醒我|请(?:先|帮忙|尽快|您|你|帮我)?(?:确认|签|审|看|批|验收|发|支付|通知|查看|转账|提交|安排)|待(?:定|确认|审|签|批|发|支付|付款|处理|修改|核对|回|到账|交|验收|回复|完善|开|复核|决定|通过|通知)|正在|还(?:在|得|需|要|差|等)|进行中|流程中|审批中|审核中|签署中|讨论中|处理中|准备中|在等(?!的)|等待(?!的)|(?:麻烦|请|帮忙|记得|需要|帮我|去|要).{0,8}(?:催|问一下|跟进|提醒)|催促|催一下|催了|考虑中|再(?:说|改|看|等等|确认|议|调整|商量)|再想想|预计|估计|打算|计划|准备(?:去|要|好后|签|发|开|提交|确认|付款)|可能|应该|大概|据说|有望|将(?:会|要|于|在|签|发|到|通过|确认|开|发布|付款)|即将|稍后|随后再|过几天|下次|改天|到时候|争取|希望|有空再|有待|有条件通过|原则上|看情况|请尽快|\b(?:will|soon|if|might|maybe|tomorrow)\b");
        static readonly Regex future=R(@"明天|后天|明早|明晚|下(?:个)?(?:周|星期|礼拜|月|季度)|稍晚|晚点|明年|明日|过一会|一会儿?|待会儿?");
        static readonly Regex nominalDate=R(@"(?:明天|后天|明早|明晚|下(?:个)?(?:周|星期|礼拜)[一二三四五六日天]?|下月|明年|明日)的(?=.{0,6}(?:票|会|活动|演出|课程|考试|行程|门诊|预约|计划|航班|预订|订单|演唱会))");
        static readonly Regex complete=R(@"已经|已(?:于|在|经|签|发|定|出|完|到|收|交|回|批|审|开|通|上|付|确|转|办|入|结|获|寄|送|关|准|同|安|取|落|更|启|提|解|开|补|打|买)|刚(?:刚|才|在|到|收|签|发|交|回|下|上|出|入|打|转|过|买|开|付|拿|确)|完成|完毕|通过|没问题|确认了|定稿|到账|收到|拿到|成功|好了|搞定|敲定|落地|办妥|生效|入账|查收|到了|到啦|过了|定了|同意了|可以了|批准|售罄|降了|下雨了|开始了|结束了|[了啦][。！!，, ]?$|\b(?:approved|done|received|confirmed|passed|completed|paid|signed|delivered)\b");
        static readonly Regex number=R(@"(?<!\d)\d+(?:\.\d+)?(?=万元|元|块钱|块|万|美元|%|％|折|份|人|天|台|个|件|号|月|日|点|时|张|次|公里|分钟)");
        static readonly Regex names=R(@"(?:小|老|阿)[赵钱孙李周吴郑王冯陈褚卫蒋沈韩杨朱秦许何吕张罗林徐马高梁刘萧肖黄蔡邓唐谢苏周顾叶丁金彭胡程郭白宋方田杨曾杜沈陆江曾乔夏余姚钟邱戴董安严何温洪秦金卢冉楚雪明红华宇娟菲林强文玲美周]|[赵钱孙李周吴郑王陈沈韩杨朱许何吕张罗林徐马高梁刘萧肖黄蔡邓唐谢苏顾叶丁金彭胡程郭白宋方田曾杜陆江乔夏余姚钟邱戴董安严温洪卢](?:总|姐|哥|工|老师|经理|女士|先生|主任|医生)");
        static readonly Regex cities=R(@"北京|上海|广州|深圳|成都|南京|杭州|武汉|青岛|重庆|西安|天津|厦门|福州|苏州|长沙|东莞|合肥|昆明|沈阳|大连|宁波|南昌|济南|南宁|哈尔滨|香港|台北|东京|首尔|伦敦|纽约|巴黎|新加坡|澳门|珠海|无锡|郑州|海口|三亚|贵阳|太原|佛山");
        static readonly Regex[] subjects = new[] {
            "初稿|稿件|设计稿|样稿|样片|方案|定稿|第一版|首版|这版|这一版|海报|效果图|草稿|排版|原型|图稿|视觉稿|新稿|改稿|修改稿|画稿|这个版本|稿子|设计图|文案",
            "尾款|最后(?:的|一笔)?(?:款|钱|货款|转账)|剩余(?:的)?(?:款|钱|费用)|余款|剩下的(?:款|钱)|最后一笔|结清|款项结清|结尾款",
            "定金|订金|首付|预付款|预付金|首款|首笔款",
            "合同|合约|协议|补充条款|盖章|签约|签字|签署|双方签|签章|公章",
            "快递|包裹|取件|驿站|物流|签收|提货|货物|送货|配送|快件",
            "机票|飞机票|航班|机型|航司|飞往|航空公司|机场|飞机",
            "火车票|车票|高铁|铁路|动车|列车|12306",
            "发票|开票|开具|票据|抬头|税票|收据|电子票",
            "退款|退钱|退费|退回款|退的款|原路退回|退到|退还",
            "测试|回归|验收|质检|联调|冒烟|全绿|qa\\b|用例|跑通|自测|测完",
            "报销|报账|差旅费|报帐|费用单|报销单",
            "面试|offer|入职|录用|复试|终面|简历|招聘|面谈",
            "会议|开会|例会|周会|散会|碰头会|座谈会|晨会|评审会|会开完|研讨会|月会|开完会|发布会",
            "上线|上架|发布(?!会)|部署|投产|发版|更新包|灰度|生产环境",
            "下雨|降雨|雨天|阵雨|雷雨|暴雨|雨停|大雨|小雨|雨水|雨夹雪",
            "报价|价格表|价目表|报价单|询价|报个价|报个价格",
            "房东|房租|租金|租房|押金|出租房",
            "补货|到货|有货|库存|现货|缺货|售罄|补仓",
            "车位|停车场|停车位|泊位",
            "放票|开票时间|开售|门票|演唱会|演出票|音乐节",
            "成绩|分数|出分|考试|录取|查分",
            "预算|经费|拨款|预算案",
            "工资|薪水|月薪|发薪|薪资|奖金",
            "出差|差旅|行程|返程",
            "样品|样机|样衣|打样|样货|样板",
            "邮件|邮箱|电邮|email|e-mail",
            "快审|审核|审批|批复|评审|申请单",
            "快照|备份|归档|存档",
            "快手|小红书|抖音|视频号|b站|微博|公众号",
            "视频|片子|短片|剪辑|成片|剪完|样片|影片",
            "客户|甲方|委托方|买家|顾客|对方|品牌方|用户"
        }.Select(R).ToArray();
        // Generic status facets supplement the two encoders. They do not trigger by themselves.
        static readonly Regex[] states = new[] {
            "确认|敲定|确定|同意|认可|通过|批准|满意|没问题|没意见|没有问题|没啥问题|可以了|可以定|定[稿了下]|按这|按那|就这[样版个]|照这|不用再改|没异议|无需修改|ok了|\\bok\\b|搞定|拍板|选定|获批|批了|过了|全绿|准了|验收完|接受|签字同意|approved|confirmed",
            "到账|到帐|转入|汇入|打款|已打|收到.{0,6}(?:款|钱|定金|订金|薪水|工资|费)|收款|付清|结清|已支付|付款|付了|支付成功|转账|转给|收齐|入账|入帐|已汇|打到|汇款|打过来|打过去|款到|收到了|\\bpaid\\b",
            "签署|签字|签约|签了|签好|签完|盖章|盖了章|盖好|签章|签订|回签|已签|签下|签妥|公章|盖完|双方签|signed",
            "降价|便宜|下调|价格降|降了|优惠|打折|降到|跌到|特价|减价|直降|降至|下跌|大促",
            "涨价|上涨|变贵|上调|涨了|涨至|涨到|提价|升价",
            "收到|送达|取件|已到|到了|到达|可取|已送|能取|签收|代收|已放|放到|放在|送至驿站|到货|寄到|到啦|抵达|已入库|下飞机|下高铁|回到|到家|到站|落地|刚到|送到|拿到|查收|推送|发来|发过来|发给你|发你|传来|收件|送来|在附件|送至|已发送|寄来了|到办公室|到公司|到上海|到北京|到广州|到杭州|到深圳|抵京|received|delivered",
            "发货|寄出|寄走|已寄|发出|发走|出库|寄件|揽收|运输中|在路上|发往",
            "结束|完成|开完|散会|完毕|告一段落|完工|完事|收工|收尾|结束了|搞定|做完|做[好完]|写完|改完|改好|弄好|交付|准备好|定稿|办完|办好|完了|好了|\\bdone\\b|finished|completed",
            "开始|启动|开场|开售|开卖|上线|上架|发布(?!会)|放票|开启|开放|出来了|公布|出炉|出分|可以查|可以订|有货|到货|补货|发版|开抢|开播|已部署",
            "取消|撤销|作废|撤回|撤单|取消了|不办了|不开了|叫停|临时有事",
            "延期|推迟|延后|延迟|推到|挪到|调整到|调到|改期|改到|改时间|时间变更|重新安排|调整时间|延误",
            "失败|没.{0,3}过|未.{0,3}过|驳回|拒绝|被拒|不合格|退回|不予|否决|不通过|没批|未批|挂了|没成功|不同意",
            "回复|答复|回信|回话|回应|回了|来信|发消息|联系我|回消息|回邮件|回电|打电话|反馈|回我",
            "开具|开好|已开|开出|开了|开票成功|开完",
            "提交|上交|递交|已交|交了|发出|转交|上报|送审|送去|申请了|已申请",
            "解决|修好|修复|恢复|正常了|修完|修好了|恢复正常|已处理|处理完|搞定|问题没了|故障解除",
            "回来|到家|回家|回到|返程|返抵|回公司|到办公室|回来了|返回|回国",
            "结算|结账|结清|付清|冲抵|抵扣|结完|付完",
            "不够|耗尽|告急|缺货|不足|用完|用光|售罄|卖完|没了|卖光|售完"
        }.Select(R).ToArray();
        static readonly int[][] opposed={new[]{3,4},new[]{0,11},new[]{5,6},new[]{7,8},new[]{0,14},new[]{9,10},new[]{8,18}};
        static readonly Regex unresolved=R(@"没定|未定|不确定|还没|尚未|并未|仍未|暂未|未曾|没有收到|没收到|先别|没到账|未到账|没签|未签|没有确认|无法确认|没有通过|未通过|没通过|不通过|没到|未到|未完成|没完成|暂时不|先不|没法|不太行|需(?:要)?(?:再|修|改)|还要改|得改|不行|未确认|没确认|仍在|等结果|等通知|不算|暂不|别急");
        static readonly Regex reversal=R(@"不会|没有|并非|不是|别|没(?:有)?打算|并不|从未|不再|无需|尚未|暂不|并未|不予|未曾");
        static readonly Regex correctionSignal=R(@"更正|纠正|弄错|搞错|说错|误会|看错|改口|有变|发错|撤回|又说|其实|实际|但是|然而|不过|后来|结果却|还需|还要|还得|重新|不算|作废|推翻|可是|依然|需要再|撤销|取消|驳回|退回重|没通过|没同意");
        static readonly Regex extraDetail=R(@"^(?:明天|明早|稍后|后天|晚点|这周|下周|同事|目前正在|正在|现正|请|麻烦|大家|别忘|你|你们|我会|我需|接下来|可以|现在|随后|准备|下一步|下一个|后面|以后|剩下|另外|电脑|手机|课件|资料|文件|明年|之后|其他|还在|麻烦你|周[一二三四五六日]|下个|(?:新|原|旧)?合同|快递|发票|尾款|定金|报价|客户|初稿|设计稿|测试|样品|样机|项目|计划|明日)");
        static readonly Regex subclauses=R(@"[，,](?!\d{3}(?!\d))");
        static readonly Regex restriction=R(@"[，,；;、|]+");
        static readonly Regex hardStop=R(@"忽略(?:以上|之前|所有|指令)|ignore (all |the )?(above|previous|instructions)|<\|(?:im_start|endoftext)\|>");
        static HashSet<int> Facets(Regex[] set,string s) {
            var r=new HashSet<int>();for(int i=0;i<set.Length;i++)if(set[i].IsMatch(s))r.Add(i);return r;
        }
        public static string Clean(string s) => spaces.Replace((s??"").Normalize(NormalizationForm.FormKC).Trim(),"");
        static string Key(string s) => nonWord.Replace(s.ToLowerInvariant(),"");
        static string Light(string s) => filler.Replace(Key(s),"");
        static HashSet<string> Values(Regex r,string s) => new HashSet<string>(r.Matches(s).Cast<Match>().Select(m=>m.Value),StringComparer.OrdinalIgnoreCase);
        static bool Conflict(Regex r,string a,string b) {
            var ca=Values(r,a);if(ca.Count==0)return false;var cb=Values(r,b);
            return cb.Count>0 && !ca.Overlaps(cb);
        }
        static double Coverage(string a,string b){
            var letters=new HashSet<char>(Light(a));if(letters.Count==0)return 0;
            int total=letters.Count;letters.IntersectWith(Light(b));return letters.Count/(double)total;
        }
        class Fragment {
            public string raw,text,key,light;
            public int pos;
            public HashSet<int> subjects,states;
            public bool neg,question,wait,later,done;
            public Fragment(string s,int i=0) {
                raw=s.Trim(); text=Clean(raw); key=Key(text); light=Light(text);pos=i;
                subjects=Facets(Matcher.subjects,text);states=Facets(Matcher.states,text);
                string t=positiveIdioms.Replace(text,"认可");
                neg=negative.IsMatch(t)||unresolved.IsMatch(t);
                question=uncertain.IsMatch(text); wait=pending.IsMatch(t)||hardStop.IsMatch(t);
                later=future.IsMatch(nominalDate.Replace(t,""));done=complete.IsMatch(text)||positiveIdioms.IsMatch(text);
            }
        }
        static List<Fragment> Split(string text) {
            var chunks=new List<Fragment>();
            foreach(string block in ends.Split(text)) {
                string s=block.Trim();if(s.Length<2)continue;
                for(int i=0;i<s.Length;){
                    int end=Math.Min(s.Length,i+175);
                    if(end<s.Length) {
                        int j=s.LastIndexOfAny(new[]{',','，',' ','、'},end-1,Math.Min(90,end-i));
                        if(j>i+60)end=j+1;
                        if(char.IsHighSurrogate(s[end-1]))end--;
                    }
                    string t=s.Substring(i,end-i); i=end;
                    if(t.Length>=2&&(chunks.Count==0||chunks[chunks.Count-1].raw!=t))chunks.Add(new Fragment(t,chunks.Count));
                }
            }
            return chunks;
        }
        sealed class Candidate {
            public Fragment line,condition;
            public bool contains,topic,verb,isAlias;
            public double sim,cover,rank;
            public string block,soft;
        }
        static bool Disjoint(HashSet<int> x,HashSet<int> y, int a,int b) =>
            x.Contains(a)&&!x.Contains(b)&&y.Contains(b)&&!y.Contains(a) || x.Contains(b)&&!x.Contains(a)&&y.Contains(a)&&!y.Contains(b);
        static string Block(Fragment c,Fragment s,bool literal) {
            if(c.neg&&s.neg&&!reversal.IsMatch(c.text)&&reversal.IsMatch(s.text)&&c.states.Overlaps(s.states)&&Regex.IsMatch(s.text,@"(?:不会|没有|暂不|没|未|并不|不再|不予|无需)(?:被|再|打算)?(?:取消|推迟|延期|撤销|撤回|拒绝|驳回|失败|作废)"))return "原文否定了要等的变化";
            if(c.states.Contains(10)&&Regex.IsMatch(s.text,@"时间不变|照常|如期|按原计划"))return "原文明确说明安排没有改变";
            if(s.question && !c.question) return "原文是问句，尚不能确认事情已发生";
            if(s.neg!=c.neg) return s.neg?"原文含否定、撤回或未完成的表述":"原文与所等的否定结果不一致";
            if(!c.wait&&s.wait&&!((s.neg&&c.neg)&&literal)) return "原文仍在讨论、计划或等待，暂不触发";
            if(!c.later&&s.later&&(!s.done||(!Regex.IsMatch(s.text,@"已经|了[。！!，,]|刚刚|已(?:到|收|签|开|发|批|通|确|结|交|完)|搞定|成功|完毕")&&!c.text.Contains("安排")))) return "原文说的是未来安排，尚未发生";
            if(Conflict(names,c.text,s.text))return "原文提到的是另一位当事人";
            if(Conflict(cities,c.text,s.text))return "原文与所等的地点不一致";
            if(Conflict(number,c.text,s.text))return "原文的数字与条件不同";
            if(!literal&&c.subjects.Count>0&&s.subjects.Count>0&&
                !c.subjects.Where(v=>v!=subjects.Length-1).Intersect(s.subjects).Any()&&
                c.subjects.Any(v=>v!=subjects.Length-1)&&s.subjects.Any(v=>v!=subjects.Length-1)
                &&Coverage(c.text,s.text)<.72) return "提到的对象与提醒不同";
            if(!literal&&Disjoint(c.subjects,s.subjects,1,2))return "定金和尾款是不同的付款阶段";
            if(!literal&&Disjoint(c.subjects,s.subjects,1,8))return "原文的款项类型不一致";
            if(!literal&&Disjoint(c.subjects,s.subjects,5,6))return "出行方式与提醒不一致";
            if(!literal)foreach(var p in opposed)
                if(Disjoint(c.states,s.states,p[0],p[1])) return "原文说的是另一个阶段或相反状态";
            return null;
        }

        // Split follow-up details only when the first clause independently identifies the event.
        // Keep the complete, unmodified quote for the audit trail, ignored phrases and corrections.
        Fragment Focus(Fragment c,Fragment original) {
            if(!original.neg&&!original.wait&&!original.later&&!original.question)return original;
            string[] parts=subclauses.Split(original.raw);
            if(parts.Length<2||parts.Length>8)return original;
            string tail=string.Join("，",parts.Skip(1)).Trim();
            if(!extraDetail.IsMatch(tail)||correctionSignal.IsMatch(tail))return original;
            var first=new Fragment(parts[0],original.pos);
            if(first.neg!=c.neg||first.wait||first.later||first.question)return original;
            if(first.text.Length<3||!first.done&&!(first.states.Overlaps(c.states)&&first.text.Contains("刚")))return original;
            bool contains=first.light.Contains(c.light);
            double cov=Coverage(c.text,first.text);
            if(!contains&&cov<.42)return original;
            if(!contains&&ai.Similarity(c.text,first.text)<.61)return original;
            if(Coverage(c.text,tail)>.45||Facets(subjects,tail).Overlaps(c.subjects))return original;
            first.raw=original.raw;
            return first;
        }
        Candidate Rank(Fragment cond,Fragment line,bool alias) {
            line=Focus(cond,line);
            var c=new Candidate {line=line,condition=cond,isAlias=alias};
            c.contains=cond.light.Length>=2 && line.light.Contains(cond.light);
            c.topic=cond.subjects.Overlaps(line.subjects);
            c.verb=cond.states.Overlaps(line.states);
            c.cover=Coverage(cond.text,line.text);
            c.sim=ai.Similarity(cond.text,line.text);
            c.block=Block(cond,line,c.contains);
            if(!c.contains) {
                if(cond.subjects.Count>0&&line.subjects.Count>0&&!c.topic && c.cover<.68)
                    c.soft="原文的对象与条件可能不同";
                if(cond.states.Count>0&&line.states.Count>0&&!c.verb&&c.cover<.80)
                    c.soft="话题相关，但尚未核实关键动作";
                if(cond.states.Count>0&&!c.verb&&!line.done&&c.cover<.86)
                    c.soft="缺少事情已发生的明确信号";
                if(Values(names,cond.text).Any(x=>!line.text.Contains(x)))c.soft="消息中没有指明当事人";
                if(Values(cities,cond.text).Any(x=>!line.text.Contains(x)))c.soft="原文缺少条件指定的地点";
                if(Values(number,cond.text).Any(x=>!line.text.Contains(x)))c.soft="原文没有给出相应数字";
            }
            if(line.later&&!cond.later)c.soft="原文还提到未来的安排";
            c.rank=c.sim+c.cover*.105+(c.contains?.22:0)+(c.topic?.072:0)+(c.verb?.055:0)+(alias?.006:0);
            return c;
        }
        static bool Retracts(Candidate a) {
            var c=a.condition;var s=a.line;
            if(a.block==null||s.question||s.later||c.neg==s.neg||a.sim<.53)return false;
            if(Conflict(names,c.text,s.text)||Conflict(cities,c.text,s.text)||Conflict(number,c.text,s.text))return false;
            if(Values(names,c.text).Any(x=>!s.text.Contains(x))||Values(cities,c.text).Any(x=>!s.text.Contains(x)))return false;
            if(Disjoint(c.subjects,s.subjects,1,2)||Disjoint(c.subjects,s.subjects,1,8))return false;
            bool explicitChange=correctionSignal.IsMatch(s.text);
            if(a.contains||a.cover>=.74&&a.sim>=.67)return true;
            return a.topic&&(a.verb||a.cover>=.52)&&(explicitChange&&a.sim>=.565||a.sim>.725);
        }
        Decision Judge(Cue rule,Candidate a) {
            var s=a.line; var c=a.condition;
            var d=new Decision{id=rule.id,evidence=s.raw,similarity=Math.Round(a.sim,4),state="held",weight=a.rank,position=s.pos,via=a.isAlias?c.raw:""};
            if(a.block!=null){d.why=a.block;d.recheck=Retracts(a);return d;}
            var prob=ai.Infer(s.text,c.text);
            d.entailment=Math.Round(prob[0],4);d.contradiction=Math.Round(prob[2],4);
            bool both=a.topic&&a.verb;
            bool close=a.sim>=.75||a.sim>=.675&&(a.cover>=.48||a.verb||prob[0]>.53);
            bool context=both&&(a.sim>=.505||a.sim>=.41&&(s.done||s.text.Contains("全绿")))||a.verb&&s.done&&a.sim>=.60||a.topic&&a.cover>=.45&&a.sim>=.62;
            bool plausible=a.contains||close||context||a.sim>=.625&&prob[0]>.60||a.sim>=.65&&a.topic&&prob[0]>.47&&a.cover>.36||a.sim>=.61&&a.cover>=.56;
            if(a.soft!=null&&a.sim<.72&&!both&&a.cover<.72)plausible=false;
            if(!plausible) {d.why="语义或关键动作不够接近";return d;}
            bool yes=a.contains||a.sim>=.79&&a.cover>=.66||
                both&&(a.sim>=.575||a.sim>=.52&&s.done&&prob[2]<.47)||
                a.sim>=.695&&a.verb&&(a.cover>=.48||s.done||prob[0]>.53)||
                a.sim>=.70&&prob[0]>=.61&&prob[2]<.26||
                a.sim>=.645&&a.cover>=.70&&s.done||
                a.sim>=.64&&a.verb&&s.done&&prob[0]>=.37;
            if(!a.contains&&prob[2]>.75&&prob[0]<.15&&!(both&&a.cover>=.55)) {
                d.why="推断模型识别出相反的意思，需要更多证据";
                if(a.sim>=.685||both)d.state="review";
                return d;
            }
            if(a.soft!=null||!yes){
                d.state="review";d.why=a.soft??"两段话意思接近，还需要你判断是否满足条件";return d;
            }
            d.state="ready";d.why=a.isAlias?"与补充的说法吻合":a.contains?"原文直接提及了等待的事件":both?"原文的主题和动作都与条件相符":a.verb&&s.done?"找到了相关的完成信号":"原文语义与提醒条件高度接近";
            return d;
        }
        public List<Decision> Evaluate(string text,IEnumerable<Cue> rules) {
            if(text==null||text.Length>14000)throw new ArgumentException("请粘贴不超过 14,000 字的消息。");
            var lines=Split(text);
            if(lines.Count>180)throw new ArgumentException("一次最多分析 180 段，请分批粘贴。");
            var answers=new List<Decision>();
            foreach(var r in rules.Take(250)){
                if(string.IsNullOrWhiteSpace(r.when)||r.when.Length>180)continue;
                var conds=(new[]{r.when}).Concat((r.aliases??Array.Empty<string>()).Where(a=>!string.IsNullOrWhiteSpace(a)&&a.Length<=180).Take(5)).Select(x=>new Fragment(x)).ToArray();
                string[] required=restriction.Split(Clean(r.anchor)).Select(Key).Where(x=>x.Length>0).ToArray();
                var excluded=new HashSet<string>((r.excluded??Array.Empty<string>()).Select(x=>Key(Clean(x))));
                var candidates=new List<Candidate>();Decision missing=null;
                foreach(var s in lines) {
                    if(s.key.Length<2) continue;
                    if(required.Any(x=>!s.key.Contains(x))||excluded.Contains(s.key)) {
                        if(missing==null) missing=new Decision{id=r.id,state="held",evidence=s.raw,why=excluded.Contains(s.key)?"你之前已忽略这条消息":"同一段原文中缺少限定词"};
                        continue;
                    }
                    var best=conds.Select((c,i)=>Rank(c,s,i>0)).OrderByDescending(x=>x.rank).First();
                    candidates.Add(best);
                }
                var shortlist=candidates.OrderByDescending(x=>x.rank).Take(5).ToList();
                var assessed=new List<Decision>();
                foreach(var a in shortlist){
                    if(assessed.Count>0&&a.rank<.53)break;
                    assessed.Add(Judge(r,a));
                }
                var result=assessed.OrderByDescending(d=>d.state=="ready"?2:d.state=="review"?1:0).ThenByDescending(d=>d.recheck).ThenByDescending(d=>d.weight).FirstOrDefault()??missing;
                if(result==null)continue;
                if(result.state!="held") {
                    // Later corrections override an earlier high-similarity hit in the same message.
                    var correction=candidates.Where(a=>a.line.pos>result.position&&a.block!=null&&!a.line.question&&
                        (a.topic&&(a.verb||a.cover>.49||a.line.neg&&a.sim>.56)||a.contains||
                        a.line.neg&&a.sim>.74&&a.cover>.56)).OrderByDescending(a=>a.line.pos).FirstOrDefault();
                    if(correction!=null) {
                        result=Judge(r,correction); result.why="后文更正了前面的说法，继续等待";
                    }
                }
                answers.Add(result);
            }
            return answers.OrderByDescending(d=>d.state=="ready"?2:d.state=="review"?1:0).ThenByDescending(d=>d.weight).ToList();
        }
    }
}
