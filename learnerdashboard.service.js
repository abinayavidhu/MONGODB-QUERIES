const invoke = require("../../lib/http/invoke");
var msg = require('../../messages/message.ts')
let _ = require('lodash');
var moment = require('moment');
var asyncLoop = require('node-async-loop');
const { toInteger } = require("lodash");

// let learnerDashboard = async (data) => {
//     try {
//         var courseData = await getCourseStatus(data);
//         if (courseData != "") {
//             let todayCount = courseData[0].totalCount;
//             let yesterdayCount = await getYesterdayCount(courseData[0].courseDates);
//             let percentage = 0;
//             if (yesterdayCount) {
//                 percentage = [(todayCount - yesterdayCount) / yesterdayCount] * 100;
//             }
//             let enrollPercentage = await percentageCalculation(percentage);
//             let obj = {};
//             var response = courseData[0].courses;
//             let enroll = {
//                 totalCount: courseData[0].totalCount, IncDecPec: enrollPercentage.IncDecPec,
//                 valueIncDecPec: enrollPercentage.valueIncDecPec
//             }
//             obj['courseEnrolled'] = enroll;
//             // suspend count block
//             let suspendData = await getLearnerCourseStatusCount(data, "incomplete");
//             let suspendArr = [];
//             if (suspendData.length) {
//                 let suspendPercentage = await percentageCalculation(suspendData[0].percent);
//                 suspendArr = [{
//                     _id: "suspend",
//                     totalCount: suspendData[0].totalCount,
//                     IncDecPec: suspendPercentage.IncDecPec,
//                     valueIncDecPec: suspendPercentage.valueIncDecPec
//                 }]
//             } else {
//                 suspendArr = [{
//                     _id: "suspend",
//                     totalCount: 0,
//                     IncDecPec: true,
//                     valueIncDecPec: 0
//                 }]
//             }
//             obj['suspend'] = suspendArr;
//             // incomplete count block
//             let incompleteData = await getLearnerCourseStatusCount(data, "start");
//             let incompleteArr = [];
//             if (incompleteData.length) {
//                 let incompletePercentage = await percentageCalculation(incompleteData[0].percent);
//                 incompleteArr = [{
//                     _id: "incomplete",
//                     totalCount: incompleteData[0].totalCount,
//                     IncDecPec: incompletePercentage.IncDecPec,
//                     valueIncDecPec: incompletePercentage.valueIncDecPec
//                 }]
//             } else {
//                 incompleteArr = [{
//                     _id: "incomplete",
//                     totalCount: 0,
//                     IncDecPec: true,
//                     valueIncDecPec: 0
//                 }]
//             }
//             obj['incomplete'] = incompleteArr;
//             // complete count block
//             let completeData = await getLearnerCourseStatusCount(data, "completed");
//             let completeArr = [];
//             if (completeData.length) {
//                 let completePercentage = await percentageCalculation(completeData[0].percent);
//                 completeArr = [{
//                     _id: "completed",
//                     totalCount: completeData[0].totalCount,
//                     IncDecPec: completePercentage.IncDecPec,
//                     valueIncDecPec: completePercentage.valueIncDecPec
//                 }]
//             } else {
//                 completeArr = [{
//                     _id: "completed",
//                     totalCount: 0,
//                     IncDecPec: true,
//                     valueIncDecPec: 0
//                 }]
//             }
//             obj['completed'] = completeArr;

//             // for getting course percentage completed
//             let getCoursePlayerStatus = await getCoursePlayerStatusData(data);

//             // ---------- last accessed courses block -----------

//             // let stringifiedValues = JSON.stringify(response).replace(/\[|\]/g,'');
//             // const rows = await query("select course_id,course_name,course_description,course_img_url from courses where course_id in (" + stringifiedValues + 
//             // ") and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC limit 6");
//             // if (rows.length) {
//                 var readcourses = {
//                     database: 'course',
//                     model: 'courses',
//                     docType: 1,
//                     query: [
//                         {$match: {"course_id" :{$in : response }} },
//                         {$match:{ $and: [{"is_active":true},{"is_published":true}]}},
//                         { "$sort": { "created_at": -1 } },
//                         { "$skip": 0 }, { "$limit": 6 }
//                         ]
//                 };
//                 let rows = await invoke.makeHttpCall("post", "aggregateData", readcourses);
//                 if (rows && rows.data && rows.data.length) {
//                 for (const iterator of rows.data) {
//                     if (getCoursePlayerStatus) {
//                         var findCoursePercentage = _.find(getCoursePlayerStatus.message, { course_id: iterator.course_id })
//                         if(findCoursePercentage) iterator.coursePlayerStatus = findCoursePercentage;
//                         else {
//                             iterator.coursePlayerStatus = {
//                                 status:null,
//                                 course_id : iterator.course_id,
//                                 course_percentage:0
//                             }
//                         }
//                     }
//                 }
//                 obj['lastAccessedCourses'] = rows.data;
//                 return obj;
//             }
//             else {
//                 obj['lastAccessedCourses'] = [];
//                 return obj;
//             }
//         }
//         else {
//             return false
//         }
//     }
//     catch (err) {
//         console.log(err);
//     }
// };

let percentageCalculation = async (percentage) => {
    try {
        var jsonData = {};
        if (Math.sign(percentage) == -1) {
            jsonData = {
                IncDecPec: false,
                valueIncDecPec: -(percentage.toFixed(0))
            }
        } else if (Math.sign(percentage) == 1 && percentage != Number.POSITIVE_INFINITY && percentage != Number.NEGATIVE_INFINITY) {
            jsonData = {
                IncDecPec: true,
                valueIncDecPec: percentage.toFixed(0)
            }
        } else if (Math.sign(percentage) == 0) {
            jsonData = {
                IncDecPec: false,
                valueIncDecPec: percentage.toFixed(0)
            }
        } else if (percentage == 0) {
            jsonData = {
                IncDecPec: false,
                valueIncDecPec: 0
            }
        }
        return jsonData
    } catch (error) {
        return { success: false, message: error }
    }

};

// let getCoursePlayerStatusData = async (params) => {
//     try {
//         var postdata = {
//             database: 'user',
//             model: 'player_status',
//             docType: 0,
//             query: { user_id: params.user_id }
//         };
//         let responsedata = await invoke.makeHttpCall("post", "readData", postdata);
//         if (responsedata.data && responsedata && responsedata.data.course_dtl) {
//             return ({ success: true, message: responsedata.data.course_dtl })
//         } else {
//             return false
//         }
//     } catch (error) {
//         return error
//     }
// }

let getYesterdayCount = async (array) => {
    return new Promise((resolve, reject) => {
        var yesterday = moment(new Date()).subtract(1, 'days').format('YYYY-MM-DD');
        var count = 0;
        asyncLoop(array, async function (element, callback) {
            if (moment(element).format('YYYY-MM-DD') <= yesterday) count += 1;
            callback();
        }, async function (err) {
            if (err) reject(err);
            else resolve(count);
        })
    })
};

let getLearnerCourseStatusCount = async (params, searchString) => {
    try {
        var postdata = {
            database: 'user',
            model: 'player_module_dtl',
            docType: 1,
            query: [
                {
                    $match: { user_id: params.user_id }
                },
                // { $unwind: "$course_dtl" },
                {
                    $group: {
                        _id: { $toLower: '$status' },
                        "course": {
                            "$push": {
                                "datefield": "$updated_on",
                            },
                        },
                        totalCount: { $sum: 1 }
                    }
                },
                {
                    $project: {
                        totalCount: 1, course: 1, status: "$_id.status"
                    },
                },
                { $match: { _id: searchString } },
                {
                    "$addFields": {
                        "tillYesterdayCount": {
                            "$size": {
                                "$filter": {
                                    "input": "$course",
                                    "as": "part",
                                    "cond": {
                                        "$lte": [
                                            "$$part.datefield",
                                            { "$dateFromString": { "dateString": moment(new Date()).subtract(1, 'days') } }
                                        ]
                                    }
                                }
                            }
                        },
                        "totalCount": {
                            "$size": {
                                "$filter": {
                                    "input": "$course",
                                    "as": "part",
                                    "cond": {
                                        "$lte": [
                                            "$$part.datefield",
                                            { "$dateFromString": { "dateString": moment(new Date()) } }
                                        ]
                                    }
                                }
                            }
                        }
                    }
                },
                {
                    "$addFields": {
                        "countDiff": {
                            "$subtract": [
                                "$totalCount",
                                "$tillYesterdayCount"
                            ]
                        }
                    }
                },
                {
                    $project: {
                        totalCount: 1,
                        percent:
                        {
                            $cond: [{ $gt: ["$tillYesterdayCount", 0] },
                            { $multiply: [{ $divide: ["$countDiff", "$tillYesterdayCount"] }, 100] }, 0]
                        }
                    }
                }
            ]
        };
        let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
        if (responsedata.data) {
            return responsedata.data
        } else {
            return [];
        }
    } catch (error) {
        return error
    }
}

let getCourseStatus = async (data) => {
    try {
        var postdata = {
            database: 'user',
            model: 'user_course_enrollment',
            docType: 1,
            query: [
                {
                    $match: {
                        $and: [{ user_id: data.user_id }, { status: true }, { is_active: true }
                        ]
                    }
                },
                {
                    $group: {
                        _id: "",
                        "course": {
                            "$push": {
                                "course_id": "$course_id",
                                "created_at": "$created_at"
                            }
                        },
                        totalCount: { $sum: 1 }
                    }
                },
                {
                    $project: {
                        totalCount: 1, courses: "$course.course_id", courseDates: "$course.created_at",
                    }
                }
            ]
        };
        let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
        if (responsedata.data) {
            return responsedata.data
        } else {
            return [];
        }
    } catch (error) {
        return error
    }
};

let learnerdashboarddata = async (data) => {
    try {
        var check_data = {
            database: 'user',
            model: 'player_module_dtl',
            docType: 1,
            query: [
                // {$unwind:{ "path": "$course_dtl", "preserveNullAndEmptyArrays": true }},
                {$match:{"user_id":data.user_id,"status" : "completed"}},
                {$group:{_id:"null","course_id":{"$addToSet":"$course_dtl.course_id"}}},    
                {$project:{"course_id":"$course_id","_id":0}}
                ]
        };
        var get_player_course = await invoke.makeHttpCall("post", "aggregateData", check_data);
        var match_course;
        if(get_player_course.data[0]){
            if(get_player_course.data[0].course_id != undefined){
             match_course = get_player_course.data[0].course_id;
            }else{
                match_course =[''];
            }
        }else{
            match_course =[''];
        }
        // All Data Call
        
        var  all_postingdata = {
            database: 'course',
            model: 'batch_details',
            docType: 1,
            query: [
                { $addFields: { batchstart: { $dateToString: { format: "%Y-%m-%d", date: "$batchstartdate" } }, batchend: { $dateToString: { format: "%Y-%m-%d", date: "$batchenddate" } } } },
                {
                    $match: {
                        "user_details.id": data.user_id
                    }
                },
                {
                    $lookup: {
                        from: "courses",
                        let: { products: "$course_details.id" },
                        pipeline: [
                            { $match: { $and: [{ $expr: { $in: ["$course_id", "$$products"] } }, { "$expr": { "$eq": ["$is_published", true] } }, { "$expr": { "$eq": ["$is_active", true] } }] } },
                        ],
                        as: "batch_course_details"
                    }
                },
                {
                    $lookup: {
                        from: "activity_details",
                        localField: "batchid",
                        foreignField: "batchid",
                        as: "activity_course_details"
                    }
                },
                { $sort: { batchstartdate: -1 } },
                { $addFields: { "batch_course_id": "$batch_course_details.course_id" } },
                {
                    $project: {
                        batch_id: "$batchid", "batch_course_details": "$batch_course_details", "activity_info": "$activity_course_details",
                        "all_course_id": "$batch_course_id", batch_start_date: "$batchstartdate", batchenddate: "$batchenddate", instructor_details: "$instructur_details", batch_name: "$batchname", batch_description: "$batchdescription"
                    }
                }
            ]
        };
        var all_data = await invoke.makeHttpCall("post", "aggregateData", all_postingdata);
        var all_batch_details = all_data.data
        // Completed Data Call
        var completed_postingdata = {
            database: 'course',
            model: 'batch_details',
            docType: 1,
            query: [
                { $addFields: { batchstart: { $dateToString: { format: "%Y-%m-%d", date: "$batchstartdate" } }, batchend: { $dateToString: { format: "%Y-%m-%d", date: "$batchenddate" } } } },
                {
                    $match: {
                        // "user_details.id": data.user_id, batchstart: { $lte: current_date }, batchend: { $gte: current_date }
                        "user_details.id": data.user_id
                    }
                },
                {
                    $lookup: {
                        from: "courses",
                        let: { products: "$course_details.id" },
                        pipeline: [
                            { $match: { $and: [{ $expr: { $in: ["$course_id", match_course] } }, { "$expr": { "$eq": ["$is_published", true] } }, { "$expr": { "$eq": ["$is_active", true] } }] } },
                        ],
                        as: "batch_course_details"
                    }
                },
                {$unwind:{ "path": "$course_details", "preserveNullAndEmptyArrays": true }},
                {$match:{"course_details.id":{$in:match_course}}},
                {
                    $lookup: {
                        from: "activity_details",
                        localField: "batchid",
                        foreignField: "batchid",
                        as: "activity_course_details"
                    }
                },
                { $sort: { batchstartdate: -1 } },
                { $addFields: { "batch_course_id": "$batch_course_details.course_id" } },
                {
                    $project: {
                        batch_id: "$batchid", "batch_course_details": "$batch_course_details", "activity_info": "$activity_course_details",
                        "all_course_id": "$batch_course_id", batch_start_date: "$batchstartdate", batchenddate: "$batchenddate", instructor_details: "$instructur_details", batch_name: "$batchname", batch_description: "$batchdescription"
                    }
                }
            ]
        };
        var completed_data = await invoke.makeHttpCall("post", "aggregateData", completed_postingdata);
        var completed_batch_details = completed_data.data;
        // Ongoing Data Call
        var ongoing_postingdata = {
            database: 'course',
            model: 'batch_details',
            docType: 1,
            query: [
                { $addFields: { batchstart: { $dateToString: { format: "%Y-%m-%d", date: "$batchstartdate" } }, batchend: { $dateToString: { format: "%Y-%m-%d", date: "$batchenddate" } } } },
                {
                    $match: {
                        // "user_details.id": data.user_id, batchstart: { $lte: current_date }, batchend: { $gte: current_date }
                        "user_details.id": data.user_id
                    }
                },
                {
                    $lookup: {
                        from: "courses",
                        let: { products: "$course_details.id" },
                        pipeline: [
                            { $match: { $and: [{ $expr: { $in: ["$course_id", "$$products"] } }, { "$expr": { "$eq": ["$is_published", true] } }, { "$expr": { "$eq": ["$is_active", true] } }] } },
                        ],
                        as: "batch_course_details"
                    }
                },
                {$unwind:{ "path": "$course_details", "preserveNullAndEmptyArrays": true }},
                {$match:{"course_details.id":{$nin:match_course}}},
                 {$unwind:{ "path": "$batch_course_details", "preserveNullAndEmptyArrays": true }},
                 {$match:{"batch_course_details.course_id":{$nin:match_course}}},
                 { $addFields: { "batch_course_id": "$batch_course_details.course_id" } },
                 {$group:{_id:"$_id",
                 "instructur_details":{$first:"$instructur_details"},
                 "user_details":{$first:"$user_details"},
                 "batch_course_id":{$first:"$batch_course_id"},
                 "batchname":{$first:"$batchname"},
                 "batchdescription":{$first:"$batchdescription"},
                 "batchstartdate":{$first:"$batchstartdate"},
                 "batchenddate":{$first:"$batchenddate"},
                 "isTeams":{$first:"$isTeams"},
                 "created_on":{$first:"$created_on"},
                 "batchid":{$first:"$batchid"},
                 "batchstart":{$first:"$batchstart"},
                 "batchend":{$first:"$batchend"},
                 "batch_course_details":{$addToSet:{
                     "_id":"$batch_course_details._id",
                     "order":"$batch_course_details.order",
                     "course_content_details":"$batch_course_details.course_content_details",
                     "parent_sub_category_id":"$batch_course_details.parent_sub_category_id",
                     "category_id": "$batch_course_details.parent_sub_category_id",
                     "super_sub_category_id":"$batch_course_details.super_sub_category_id",
                     "catalogue_id":"$batch_course_details.catalogue_id",
                     "course_name":"$batch_course_details.course_name",
                     "course_description":"$batch_course_details.course_description",
                     "course_long_description":"$batch_course_details.course_long_description",
                     "course_img_url":"$batch_course_details.course_img_url",
                     "pre_requisite":"$batch_course_details.pre_requisite",
                     "preview_video":"$batch_course_details.preview_video",
                     "author_details":"$batch_course_details.author_details",
                     "coursepartner_details":"$batch_course_details.coursepartner_details",
                     "takeway_details":"$batch_course_details.takeway_details",
                     "certificate_name":"$batch_course_details.certificate_name",
                     "course_mode":"$batch_course_details.course_mode",
                     "course_type":"$batch_course_details.course_type",
                     "course_language":"$batch_course_details.course_language",
                     "feed_back":"$batch_course_details.feed_back",
                     "drm":"$batch_course_details.drm",
                     "user_role":"$batch_course_details.user_role",
                     "user_id":"$batch_course_details.user_id",
                     "user_name":"$batch_course_details.user_name",
                     "version":"$batch_course_details.version",
                     "location":"$batch_course_details.location",
                     "course_start_datetime":"$batch_course_details.course_start_datetime",
                     "course_end_datetime":"$batch_course_details.course_end_datetime",
                     "advertised_start":"$batch_course_details.advertised_start",
                     "course_video_url":"$batch_course_details.course_video_url",
                     "social_sharing_url" : "$batch_course_details.social_sharing_url",
        			"certificate_display_behaviour" : "$batch_course_details.certificate_display_behaviour",
        			"certificates_show_before_end" : "$batch_course_details.certificates_show_before_end",
        			"certificate_html_view_enabled" : "$batch_course_details.certificate_html_view_enabled",
        			"has_any_active_web_certificate" : "$batch_course_details.has_any_active_web_certificate",
        			"lowest_passing_grade" : "$batch_course_details.lowest_passing_grade",
        			"mobile_available" :"$batch_course_details.mobile_available",
        			"visible_to_staff_only":"$batch_course_details.visible_to_staff_only",
        			"enrollment_start" : "$batch_course_details.enrollment_start",
        			"enrollment_end" : "$batch_course_details.enrollment_end",
        			"invitation_only" :"$batch_course_details.invitation_only",
        			"max_student_enrollments_allowed" : "$batch_course_details.max_student_enrollments_allowed",
        			"announcement" : "$batch_course_details.announcement",
        			"catalog_visibility" : "$batch_course_details.catalog_visibility",
        			"short_description" : "$batch_course_details.short_description",
        			"self_paced" :"$batch_course_details.self_paced",
        			"marketing_url" :"$batch_course_details.marketing_url",
        			"certificate_available_date" : "$batch_course_details.certificate_available_date",
        			"article_count" :"$batch_course_details.article_count",
        			"downloadable_resource_count" :"$batch_course_details.downloadable_resource_count",
        			"course_level" : "$batch_course_details.course_level",
        			"step_towards" : "$batch_course_details.step_towards",
        			"rating" :"$batch_course_details.rating",
        			"price" : "$batch_course_details.price",
        			"course_category" :"$batch_course_details.course_category",
        			"created_by" : "$batch_course_details.created_by",
        			"updated_by" : "$batch_course_details.updated_by",
        			"admin_id" :"$batch_course_details.admin_id",
        			"is_published" : "$batch_course_details.is_published",
        			"learner_count" : "$batch_course_details.learner_count",
        			"is_active" :"$batch_course_details.is_active",
        			"published_by" :"$batch_course_details.published_by",
        			"publisher_id" : "$batch_course_details.publisher_id",
        			"updated_by_id" : "$batch_course_details.updated_by_id",
        			"course_id" : "$batch_course_details.course_id",
        			"created_at" :"$batch_course_details.created_at",
        			"updated_at" : "$batch_course_details.updated_at",
        			"published_on" : "$batch_course_details.published_on",
        			"published_on_date" :"$batch_course_details.published_on_date",
                 }}
                 }},
                {
                    $lookup: {
                        from: "activity_details",
                        localField: "batchid",
                        foreignField: "batchid",
                        as: "activity_course_details"
                    }
                },
                { $sort: { batchstartdate: -1 } },
                { $addFields: { "batch_course_id": "$batch_course_details.course_id" } },
                {
                    $project: {
                        batch_id: "$batchid", "batch_course_details": "$batch_course_details", "activity_info": "$activity_course_details",
                        "all_course_id": "$batch_course_id", batch_start_date: "$batchstartdate", batchenddate: "$batchenddate", instructor_details: "$instructur_details", batch_name: "$batchname", batch_description: "$batchdescription"
                    }
                }
            ]
        };        
        let responsedata = await invoke.makeHttpCall("post", "aggregateData", ongoing_postingdata);
        var ongoing_batch_details = responsedata.data
        var perform_data;
        if(data.request_type == "all"){
            perform_data = all_batch_details
        }
        if(data.request_type == "completed"){
            perform_data = completed_batch_details
        }
        else if(data.request_type == "ongoing"){
            perform_data = ongoing_batch_details
        }
        var batch_details = [];
        if (perform_data.length > 0) {
            var all_course_arr = [];
            var all_batch_id = [];
            for (const iterator of perform_data) {
                all_batch_id.push(iterator.batch_id);
                for (const iterator2 of iterator.all_course_id) {
                    if (all_course_arr.includes(iterator2) == false) {
                        all_course_arr.push(iterator2);
                    }
                }
            }
            var postdata = {
                database: 'wca',
                model: 'module_details',
                docType: 1,
                query: [{ $match: { "courseid": { $in: all_course_arr } } }]
            };
            let wcadata = await invoke.makeHttpCall("post", "aggregateData", postdata);
            var useruploadeddocdata = {
                database: 'user',
                model: 'player_module_dtl',
                docType: 1,
                query: [{ $match: { "user_id": data.user_id } },
                { $addFields: { batch_array: all_batch_id } },
                {
                    $lookup: {
                        from: "user_uploaded_doc",
                        localField: "user_id",
                        foreignField: "user_id",
                        as: "user_assignment_details"
                    }
                },
                // { $match: { "user_assignment_details.user_id": data.user_id } },
                { $addFields: { assignment_batch_details: "$user_assignment_details.files" } },
                { $addFields: { project_batch_details: "$user_assignment_details.projectActivity" } }
                ]
            }
            let playeranduseruploaddoc = await invoke.makeHttpCall("post", "aggregateData", useruploadeddocdata);
            for (const iterator of perform_data) {
                for (const seciterator of iterator.activity_info) {
                    for (const literator of seciterator.moduledetails) {
                        // DATA DEPENDENCY ON INSTRUCTOR LEAD SESSION COUNT
                        // var check_instructor_lead_session_total_count = _.filter(literator.topicdetails, { "activitytype": "Live Classroom" })
                        var check_project_total_count = _.filter(literator.topicdetails, { "activitytype": "Project" })
                        var check_assignment_total_count = _.filter(literator.topicdetails, { "activitytype": "Assignment" })
                        if(iterator.batch_course_details.length > 0){
                            for (const matchiterator of iterator.batch_course_details) {
                                if (matchiterator.total_mid_course_project_count != undefined) {
                                    matchiterator.total_mid_course_project_count = matchiterator.total_mid_course_project_count + check_project_total_count.length
                                }
                                else {
                                    matchiterator.total_mid_course_project_count = check_project_total_count.length
                                } 
                                if (matchiterator.assignment_total_count != undefined) {
                                    matchiterator.assignment_total_count = matchiterator.assignment_total_count + check_assignment_total_count.length
                                }
                                else {
                                    matchiterator.assignment_total_count = check_assignment_total_count.length
                                }  
                            }
                        }
                    }
                }
                if (iterator.batch_course_details.length > 0) {
                    for (const secniterator of iterator.batch_course_details) {
                        secniterator.thread_count = 0;
                        secniterator.reply_count = 0;
                        secniterator.comment_count = 0;
                        if(secniterator.course_id != undefined){
                        var format_data = {
                            courseid : secniterator.course_id,
                            user_id: data.user_id
                        }
                        var check_instructor_lead_session_count = await getTopicAttendanceDetailsByUsername(format_data);
                        var forumdata = {
                            database: 'user',
                            model: 'comment_status',
                            docType: 1,
                            query: [{ $match: { "course_details.course_id": secniterator.course_id,"batch_details.batch_id": iterator.activity_info[0].batchid } }, { $addFields: { courseid: "$course_details.course_id" } }]
                        }
                        let discussiondata = await invoke.makeHttpCall("post", "aggregateData", forumdata);
                        if(check_instructor_lead_session_count.success == true){
                            secniterator.instructor_lead_session_total_count = 0;
                            secniterator.instructor_lead_session_total_count = check_instructor_lead_session_count.data.Activity.length;
                            var get_instructor_led = await get_instructor_led_data(format_data); 
                            secniterator.instructor_lead_session_completed_count = get_instructor_led.length
                        }
                        var find_activity = _.find(iterator.activity_info, { courseid: secniterator.course_id });
                        if (find_activity != undefined) {
                            secniterator.activity_info = find_activity
                        }
                        else {
                            secniterator.activity_info = {}
                        }
                        if (playeranduseruploaddoc.data.length > 0) {
                            var findassignment;
                            if(playeranduseruploaddoc.data[0].user_assignment_details.length != 0){
                                findassignment = _.find(playeranduseruploaddoc.data[0].user_assignment_details[0].files, { course_id: secniterator.course_id });
                            }
                            if (findassignment != undefined) {
                                if (findassignment.submit_status != "notsubmitted") {
                                    if (secniterator.assignment_submitted_count == undefined) {
                                        secniterator.assignment_submitted_count = 1
                                    }
                                    else {
                                        secniterator.assignment_submitted_count = secniterator.assignment_submitted_count + 1
                                    }
                                }
                                else {
                                    secniterator.assignment_submitted_count = 0
                                }
                            }
                            else {
                                secniterator.assignment_submitted_count = 0
                            }
                        }
                        else {
                            secniterator.assignment_submitted_count = 0
                        }
                        // if (secniterator.assignment_total_count != undefined) {
                        //     secniterator.assignment_total_count = secniterator.assignment_total_count + check_assignment_total_count.length
                        // }
                        // else {
                        //     secniterator.assignment_total_count = check_assignment_total_count.length
                        // }
                        if (playeranduseruploaddoc.data.length > 0) {
                            var get_project_submitted_count = _.find(playeranduseruploaddoc.data[0].project_batch_details[0], { course_id: secniterator.course_id })
                            if (get_project_submitted_count != undefined) {
                                if (get_project_submitted_count.submit_status != "notsubmitted") {
                                    if (secniterator.completed_mid_course_project_count == undefined) {
                                        secniterator.completed_mid_course_project_count = 1
                                    }
                                    else {
                                        secniterator.completed_mid_course_project_count = secniterator.completed_mid_course_project_count + 1
                                    }
                                }
                                else {
                                    secniterator.completed_mid_course_project_count = 0
                                }
                            }
                            else {
                                secniterator.completed_mid_course_project_count = 0
                            }
                        }
                        else {
                            secniterator.completed_mid_course_project_count = 0
                        }
                        // if (secniterator.total_mid_course_project_count != undefined) {
                        //     secniterator.total_mid_course_project_count = secniterator.total_mid_course_project_count + check_project_total_count.length
                        // }
                        // else {
                        //     secniterator.total_mid_course_project_count = check_project_total_count.length
                        // }
                        var check_modules = _.find(wcadata.data, { courseid: secniterator.course_id })
                        if (check_modules != undefined) {
                            secniterator.total_module_count = check_modules.coursedetails.length
                            for (const topiciterator of check_modules.coursedetails) {
                                if(secniterator.total_topic_count == undefined){
                                    secniterator.total_topic_count = topiciterator.moduledetails.length
                                }
                                else{
                                    secniterator.total_topic_count = secniterator.total_topic_count + topiciterator.moduledetails.length 
                                }
                            }
                            secniterator.week_total_count = check_modules.coursedetails.length
                            secniterator.image_self_paced_learning_time = iterator.image_self_paced_learning_time
                            secniterator.total_duration = check_modules.coursetime
                        }
                        else {
                            secniterator.total_module_count = 0
                            secniterator.total_topic_count = 0
                            secniterator.week_total_count = 0
                        }
                        if (secniterator.assignment_submitted_count == undefined) {
                            secniterator.assignment_submitted_count = 0
                        }
                        if (secniterator.completed_mid_course_project_count == undefined) {
                            secniterator.completed_mid_course_project_count = 0
                        }
                        if (secniterator.instructor_lead_session_completed_count == undefined) {
                            secniterator.instructor_lead_session_completed_count = 0
                        }
                        if (secniterator.instructor_lead_session_total_count == undefined) {
                            secniterator.instructor_lead_session_total_count = 0
                        }
                        if (playeranduseruploaddoc.data.length > 0) {
                            var get_self_paced_learning_progression = _.find(playeranduseruploaddoc.data[0].course_dtl, { course_id: secniterator.course_id });
                            if (get_self_paced_learning_progression != undefined) {
                                secniterator.course_status = get_self_paced_learning_progression.status
                                secniterator.self_paced_learning_progression = get_self_paced_learning_progression.course_percentage
                                var check_count = _.filter(get_self_paced_learning_progression.module, {"status" : "Passed"});
                                secniterator.week_completed_count = check_count.length
                                secniterator.current_week_count = iterator.batch_start_date ? getcurrentWeek(iterator.batch_start_date,iterator.batchenddate,true) :0
                                secniterator.actual_total_week = iterator.batch_start_date ? getcurrentWeek(iterator.batch_start_date,iterator.batchenddate,false) :0
                                secniterator.completed_module_count = check_count.length
                                var count = 0;
                                for (const topiterator of get_self_paced_learning_progression.module) {
                                    var check_topic_count = _.filter(topiterator.topic, {"status" : "Passed"})
                                    count = count + check_topic_count.length
                                }
                                secniterator.completed_topic_count = count
                            }
                            else {
                                secniterator.self_paced_learning_progression = "0"
                                secniterator.completed_module_count = 0
                            }
                        }
                        else {
                            secniterator.self_paced_learning_progression = "0"
                            secniterator.completed_module_count = 0
                        }
                        secniterator.batch_start_date = iterator.batch_start_date
                        secniterator.batch_end_date = iterator.batchenddate
                        secniterator.batch_name = iterator.batch_name
                        secniterator.batch_description = iterator.batch_description
                        secniterator.batch_instructor_details = iterator.instructor_details
                        if (discussiondata.data.length > 0) {
                            var check = _.filter(discussiondata.data, { "courseid": secniterator.course_id});
                            if (check.length > 0) {
                                var check_active_thread_length = _.filter(check, { is_active: true })
                                secniterator.thread_count = 0
                                for (const secoiterator of check_active_thread_length) {
                                    if (secoiterator.batch_details && secoiterator.batch_details.batch_id != undefined) {
                                        if (all_batch_id.includes(secoiterator.batch_details.batch_id) == true) {
                                            secniterator.thread_count = secniterator.thread_count + 1
                                            for (const thirditerator of secoiterator.comment_details) {
                                                if (thirditerator.nodebb_response != undefined) {
                                                    if (thirditerator.nodebb_response.toPid != undefined) {
                                                        if (secniterator.reply_count == undefined) {
                                                            secniterator.reply_count = 1
                                                        }
                                                        else {
                                                            secniterator.reply_count = secniterator.reply_count + 1
                                                        }
                                                    }
                                                    else {
                                                        if (secniterator.comment_count == undefined) {
                                                            secniterator.comment_count = 1
                                                        }
                                                        else {
                                                            secniterator.comment_count = secniterator.comment_count + 1

                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                            // else {
                            //     secniterator.thread_count = 0
                            //     secniterator.reply_count = 0
                            //     secniterator.comment_count = 0
                            // }
                        }
                        else {
                            secniterator.thread_count = 0
                            secniterator.reply_count = 0
                            secniterator.comment_count = 0
                        }
                        // Unknown Details
                        if(check_instructor_lead_session_count.data != undefined){
                            secniterator.image_instructor_lead_session_time = JSON.stringify(check_instructor_lead_session_count.data.instructor_lead_hours)
                        }
                        else{
                            secniterator.image_instructor_lead_session_time = ""
                        }
                        secniterator.image_internal_assesment = "";
                        secniterator.image_mid_course_project = secniterator.total_mid_course_project_count
                        secniterator.image_final_assesment = "";
                        secniterator.internal_assesment = "";
                        secniterator.final_assesment = "";
                        secniterator.week_total_count = 16;
                        secniterator.week_completed_count = 0;
                        secniterator.current_week_count = secniterator.current_week_count ? secniterator.current_week_count : 0,
                        secniterator.actual_total_week = secniterator.actual_total_week ? secniterator.actual_total_week : 0,
                        secniterator.credits = 0;
                        batch_details.push(secniterator);
                    }
                }
            }
            }
        }
        const key = "course_id";
        const array = [...new Map(batch_details.map(item =>
                      [item[key], item])).values()];

        var ong_count = 0; var comp_count = 0; var all_count = 0;
        if(ongoing_batch_details.length > 0){

            var ongoing_course_arr = [];
            for (const iterator_1 of ongoing_batch_details) {
                for (const iterator_2 of iterator_1.batch_course_details) {
                    if(iterator_2.course_id != undefined){
                    if (ongoing_course_arr.includes(iterator_2) == false) {
                        ongoing_course_arr.push(iterator_2);
                    }
                }
                }
            }
        const key2 = "course_id";
        const ongoing_arr = [...new Map(ongoing_course_arr.map(item =>
                      [item[key2], item])).values()];
            ong_count = ongoing_arr.length
        }
        if(completed_batch_details.length > 0){

            var completed_course_arr = [];
            for (const iterator_1 of completed_batch_details) {
                for (const iterator_2 of iterator_1.batch_course_details) {
                    if(iterator_2.course_id != undefined){
                    if (completed_course_arr.includes(iterator_2) == false) {
                        completed_course_arr.push(iterator_2);
                    }
                }
                }
            }

            const key1 = "course_id";
            const array1 = [...new Map(completed_course_arr.map(item =>
                          [item[key1], item])).values()];
                comp_count = array1.length

        }
        if(all_batch_details.length > 0){

            var all_course_dtl_arr = [];
            for (const iterator_1 of all_batch_details) {
                for (const iterator_2 of iterator_1.batch_course_details) {
                    if(iterator_2.course_id != undefined){
                    if (all_course_dtl_arr.includes(iterator_2) == false) {
                        all_course_dtl_arr.push(iterator_2);
                    }
                }
                }
            }
            const key3 = "course_id";
            const all_arr = [...new Map(all_course_dtl_arr.map(item =>
                          [item[key3], item])).values()];
                all_count =  all_arr.length 
        }
        var sort_array = _.orderBy(array, ['order'],['asc']);
        var response = {
            batch_course_details: sort_array,
            ongoing_count: ong_count,
            completed_count: comp_count,
            all_count: all_count
        }
        return response
    } catch (error) {
        return error
    }
};

let learnerenrolleddashboarddata = async (data) => {
    try {
        // if(data.pagenumber == "undefined"){
        //     data.pagenumber = 0
        // }
        // var limit_record = 20;
        // var skip_record = parseInt(data.pagenumber) * parseInt(limit_record);
        var ongoing_courses = [];
        var completed_courses = [];
        var all_courses = [];
        var postdata = {
            database: 'course',
            model: 'user_course_mapping',
            docType: 1,
            query: [{ $match: { user_id: data.user_obj_id } },
            {
                $lookup: {
                    from: "courses",
                    let: { products: "$course_id" },
                    pipeline: [
                        { $match: { $and: [{ $expr: { $in: ["$course_id", "$$products"] } }, { "$expr": { "$eq": ["$is_published", true] } }, { "$expr": { "$eq": ["$is_active", true] } }] } },
                        // { "$skip": skip_record },{ "$limit": limit_record }
                    ],
                    as: "enrolled_course_details"
                }
            }
        ]
        };
        let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
        if (responsedata.data.length > 0) {
            if (responsedata.data[0].course_id.length > 0) {
                var postingdata = {
                    database: 'wca',
                    model: 'module_details',
                    docType: 1,
                    query: [{ $match: { "courseid": { $in: responsedata.data[0].course_id } } },
                    { $addFields: { topic_count: { "$size": "$coursedetails.moduledetails" } } },
                    { $addFields: { module_count: { "$size": "$coursedetails" } } },
                    {
                        $project: {
                            course_id: "$courseid",
                            total_module_count: "$module_count",
                            total_topic_count: "$topic_count",
                            coursetime: "$coursetime"
                        }
                    }
                    ]
                };
                let wcadata = await invoke.makeHttpCall("post", "aggregateData", postingdata);
                var playerstatus = {
                    database: 'user',
                    model: 'player_module_dtl',
                    docType: 0,
                    query: { "user_id": data.user_id}
                }
                let playerdata = await invoke.makeHttpCall("post", "readData", playerstatus);
                if(playerdata.data != undefined){
                    for (const iterator of responsedata.data[0].enrolled_course_details) {
                        var check_enrolled_count;
                         check_enrolled_count = _.find(playerdata.data, {course_id : iterator.course_id});
                        if(check_enrolled_count == undefined){
                            check_enrolled_count = iterator;
                        } 
                      if(check_enrolled_count != undefined){
                        if(check_enrolled_count.status == "completed"){
                            iterator.course_status = "completed";
                        }else if(check_enrolled_count.status == "incomplete"){
                            iterator.course_status = "incomplete";
                        }else if(check_enrolled_count.status == "suspend"){
                            iterator.course_status = "suspend";
                        }else{
                            iterator.course_status = "start";
                        }
                    }
                        if(check_enrolled_count != undefined){
                            if(check_enrolled_count.status == "completed"){
                                iterator.course_status = "completed";
                                completed_courses.push(iterator);
                            }else{
                                ongoing_courses.push(iterator);
                            }
                            all_courses.push(iterator);
                            var check_count = _.filter(check_enrolled_count.module, {"status" : "Passed"});
                            iterator.completed_module_count = check_count.length
                            var count = 0;
                            if(check_enrolled_count.module != undefined){
                            for (const topiciterator of check_enrolled_count.module) {
                                var check_topic_count = _.filter(topiciterator.topic, {"status" : "Passed"})
                                count = count + check_topic_count.length
                            }
                        }
                            iterator.completed_topic_count = count
                            iterator.self_paced_learning_progression = check_enrolled_count.course_percentage?check_enrolled_count.course_percentage:0
                            iterator.image_self_paced_learning_time =  iterator.image_self_paced_learning_time
                        }
                        if(wcadata.data.length > 0){
                            var get_total_module_count = _.find(wcadata.data, {course_id: iterator.course_id});
                            if(get_total_module_count != undefined){
                                iterator.total_module_count = get_total_module_count.total_module_count
                                iterator.total_topic_count = get_total_module_count.total_topic_count
                                iterator.total_duration = get_total_module_count.coursetime
                            }
                            else{
                                iterator.total_module_count = 0
                                iterator.total_topic_count = 0
                                iterator.total_duration = ""
                            }
                        }
                    }
                }
            }
        }else{
            enrolled_course_details = [];
        }
        var enrolled_course_details;
        if(data.request_type == "ongoing"){
            enrolled_course_details = ongoing_courses
        }
        if(data.request_type == "completed"){
            enrolled_course_details = completed_courses
        }
        if(data.request_type == "all"){
            enrolled_course_details = all_courses
        }
        var sort_array = _.orderBy(enrolled_course_details, ['order'],['asc']);
        var response = {
            enrolled_course_details: sort_array,
            ongoing_count: ongoing_courses.length,
            completed_count: completed_courses.length,
            all_count: all_courses.length
        }
        return response
    } catch (error) {
        return error
    }
};

const getTopicAttendanceDetailsByUsername = async (params) => { // Get 
    try {
        const date = new Date();
        var postdata = {
            database: 'course',
            model: 'batch_details',
            docType: 1,
            query: [{
                $match: {
                    "user_details.id": params.user_id
                }
            },
            {
                $lookup:
                {
                    from: "activity_details",
                    localField: "batchid",
                    foreignField: "batchid",
                    as: "result"
                }
            },
            { $unwind: "$result" },
            { $unwind: "$result.moduledetails" },
            { $unwind: "$result.moduledetails.topicdetails" },

            { $match: { "result.moduledetails.topicdetails.status": "true" } },
            { $match: { "result.moduledetails.topicdetails.courseid": params.courseid,"result.moduledetails.topicdetails.activitytype" : "Live Classroom" } },            
            {
                $addFields:{ 
                "Status": {
                "$cond": { 
                  "if": { "$gt": [ "$result.moduledetails.topicdetails.startdate", date] }, 
                  "then": "Up Coming",
                  "else": {
                    "$cond": {
                      "if": { "$lt": ["$result.moduledetails.topicdetails.enddate", date]}, 
                      "then": "Completed", 
                      "else": "On going"
                            }
                        }
                    }
                }}
            },
            { 
               $project: { 
                            activity_details: "$result.moduledetails.topicdetails" , "status":"$Status"
        
                    } 
            }]
        };
        let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
        
        var postdata1 = {
            database: 'course',
            model: 'batch_details',
            docType: 1,
            query: [{
                $match: {
                    "user_details.id": params.user_id
                }
            },
            {
                $lookup:
                {
                    from: "activity_details",
                    localField: "batchid",
                    foreignField: "batchid",
                    as: "result"
                }
            },
            { $unwind: "$result" },
            { $unwind: "$result.moduledetails" },
            { $unwind: "$result.moduledetails.topicdetails" },

            { $match: { "result.moduledetails.topicdetails.status": "true",
            "result.moduledetails.topicdetails.activitytype": "Live Classroom",
            "result.moduledetails.topicdetails.courseid": params.courseid  } },
            { 
                $project: { 
                             activity_details: "$result.moduledetails.topicdetails" , "status":"$Status"
         
                     } 
             }
            ]
        };
        const result = await invoke.makeHttpCall('post', 'aggregateData', postdata1);
        // var postdata1 = {
        //     database: 'course',
        //     model: 'batch_details',
        //     docType: 1,
        //     query: [
        //         {
        //             $match: {
        //                 "course_details.id": params.courseid,
        //                 "user_details.id": params.user_id
        //             }
        //         },
        //         {
        //             $lookup: {
        //                 from: "activity_details",
        //                 localField: "batchid",
        //                 foreignField: "batchid",
        //                 as: "activity_details"
        //                 }
        //         },
        //         {
        //             $unwind:{ "path": "$activity_details", "preserveNullAndEmptyArrays": true }
        //         },
        //         {
        //             $match: {
        //                 "activity_details.courseid": params.courseid
        //             }
        //         },
        //         {
        //             $unwind:{ "path": "$activity_details.moduledetails","preserveNullAndEmptyArrays": true}
        //         },
        //         {
        //             $unwind:{ "path": "$activity_details.moduledetails.topicdetails","preserveNullAndEmptyArrays": true }
        //         },
        //                     { $match: { $or: [ { "activity_details.moduledetails.topicdetails.activitytype": "Live Classroom"},
        //                     {"activity_details.moduledetails.topicdetails.activitytype": "Recorded"}] } },
        //         {
        //             $unwind: { "path": "$activity_details.moduledetails.topicdetails.attendencedetails","preserveNullAndEmptyArrays": true }
        //         },
        //         {
        //             $match: {
        //                     "activity_details.moduledetails.topicdetails.attendencedetails.Learners" : params.full_name
        //                     }
        //         },
        //         {
        //             $project: {
        //                 "activity": "$activity_details.moduledetails.topicdetails"
        //             }
        //         }
        //     ]
        // };
        // const result = await invoke.makeHttpCall('post', 'aggregateData', postdata1);
        // console.log(result);
        const finalResponse = {
            'Activity': responsedata.data,
            // 'Attendance': result.data
        };
        if(result.data.length > 0){
            var total_instructor_lead_session_time = 0;
            for (const iterator of result.data) {
                const diffTime = Math.abs(new Date(iterator.activity_details.enddate) - new Date(iterator.activity_details.startdate));
                const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
                var hours = diffDays * 24
                total_instructor_lead_session_time = total_instructor_lead_session_time + hours
            }
            finalResponse.instructor_lead_hours = total_instructor_lead_session_time
        }
        if (responsedata && responsedata.data.length) {
            // return { success: true, message: 'Found Data!', data: finalResponse };
            return { success: true, message: 'Found Data!', data: finalResponse};
        } else {
            return { success: false, message: 'There is no record' };
        }
    } catch (err) {
        console.log(err);
        return { success: false, message: 'Error While Fetching!' };
    }
};

let get_instructor_led_data = async (data) => {
    try {
        var postdata = {
            database: 'course',
            model: 'batch_details',
            docType: 1,
            query: [{$match: {"user_details.id": data.user_id}},
            { $lookup:{
                    from: "activity_details",
                    localField: "batchid",
                    foreignField: "batchid",
                    as: "result"
                }},
            {$unwind:{ "path": "$result", "preserveNullAndEmptyArrays": true }},
            {$unwind:{ "path": "$result.moduledetails", "preserveNullAndEmptyArrays": true }},
            {$unwind:{ "path": "$result.moduledetails.topicdetails", "preserveNullAndEmptyArrays": true }},
            { $match: { "result.moduledetails.topicdetails.status": "true","result.moduledetails.topicdetails.activitytype": "Live Classroom","result.moduledetails.topicdetails.courseid": data.courseid } },
            {$unwind:{ "path": "$result.moduledetails.topicdetails.attendencedetails", "preserveNullAndEmptyArrays": true }},
            {$match:{"result.moduledetails.topicdetails.attendencedetails.UserId":data.user_id}},
            {"$addFields": { "user_status": 
                {$switch: {
                   branches: [
                      { case: {$eq: ['$result.moduledetails.topicdetails.attendencedetails.Attendence', 'yes']}, then: 'Present' },
                      { case: {$eq: ['$result.moduledetails.topicdetails.attendencedetails.Attendence', 'Yes']}, then: 'Present' },
                      { case: {$eq: ['$result.moduledetails.topicdetails.attendencedetails.Attendence', 'YEs']}, then: 'Present' },
                      { case: {$eq: ['$result.moduledetails.topicdetails.attendencedetails.Attendence', 'YES']}, then: 'Present' },
                      { case: {$eq: ['$result.moduledetails.topicdetails.attendencedetails.Attendence', 'yeS']}, then: 'Present' },
                      { case: {$eq: ['$result.moduledetails.topicdetails.attendencedetails.Attendence', 'yES']}, then: 'Present' },
                      { case: {$eq: ['$result.moduledetails.topicdetails.attendencedetails.Attendence', 'y']}, then: 'Present' },
                      { case: {$eq: ['$result.moduledetails.topicdetails.attendencedetails.Attendence', 'Y']}, then: 'Present' } ],
                   default: "Absent"
                   }}}},
                   {$match:{"user_status":"Present"}},
                   {$project:{"_id":1,"attendencedetails":"$result.moduledetails.topicdetails.attendencedetails","user_status":"$user_status"}}
]
        };
        let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
        if (responsedata.data) {
            return responsedata.data
        } else {
            return [];
        }
    } catch (error) {
        return error
    }
};

// function for pagination Array
function paginate(array, page_size, page_number) {
    return array.slice(page_number * page_size, (page_number+1) * page_size);
}

let liveClassRoomData = async (params) => {
    try {
        let array = [
            { $unwind: "$files" },
            { $match: { $or: [{ course_id: params.courseId ,"is_active": true,"files.fileType": "Recording Sessions"},{"batchId":params.batchId,course_id: params.courseId ,"is_active": true,"files.fileType": "Recording Sessions"}] } },
            { $sort: { _id: -1 } }
        ];

        // if(params.searchString != "undefined"){
        //     array.push(
        //         { $match: { $or: [{ "module_id": { "$regex": params.searchString , "$options": "i" } }, 
        //                     { "topic_id": { "$regex": params.searchString , "$options": "i" } },
        //                     { "files.type_name": { "$regex": params.searchString , "$options": "i" } }]}})
        //      }
        var postData = {
            database: 'wca',
            model: 'rf_doc_detail',
            docType: 1,
            query: array
        };
        // pagination & columnwise search Imp - Intustry Talk
        if (params.searchFilter!="undefined" && params.hasOwnProperty('searchFilter') && params.searchFilter != ""){
            var matchFilter = [];
            if(params.searchFilter.module_id!=undefined && params.searchFilter.module_id!=""){
                matchFilter.push({'module_id': { $regex: params.searchFilter.module_id, $options: 'i'  }})
            }if(params.searchFilter.topic_id!=undefined && params.searchFilter.topic_id!=""){
                matchFilter.push({'topic_id': { $regex: params.searchFilter.topic_id, $options: 'i'  }})
            }if(params.searchFilter.filename!=undefined && params.searchFilter.filename!=""){
                matchFilter.push({'files.filename': { $regex: params.searchFilter.filename, $options: 'i'  }})
            }
            if(matchFilter.length){
                postData.query.splice(2, 0 , {$match : {$and: matchFilter}})
            }
        }
        
        let responseData = await invoke.makeHttpCall("post", "aggregateData", postData);
        if (responseData && responseData.data.length) {

            var getActivityData = {
                database: 'course',
                model: 'activity_details',
                docType: 1,
                query:   [
                    {$match:{$and:[{courseid:params.courseId},{batchid:params.batchId}]}},
                    { $unwind: "$moduledetails" },
                    {$unwind:"$moduledetails.topicdetails"}
                    ]
            };
            let activityData = await invoke.makeHttpCall("post", "aggregateData", getActivityData);
            if(activityData && activityData.data && activityData.data.length){
                responseData.data.map((myobj)=>{
                    activityData.data.map((element)=>{
                        if(element.moduledetails && element.moduledetails.modulename == myobj.module_id &&
                        element.moduledetails.topicdetails && 
                        element.moduledetails.topicdetails.topicname == myobj.topic_id &&
                        element.moduledetails.topicdetails.activitytype== 'Recorded' &&
                        myobj.files && element.moduledetails.topicdetails.link == myobj.files.path){
                            myobj.activityid = element.moduledetails.topicdetails.activityid;
                            myobj.activityname = element.moduledetails.topicdetails.activityname;
                        }
                    })
                })
            }
            if(params.pagenumber){
                if (responseData && responseData.data.length>0){
                    let paginatedMergedArray = await paginate(responseData.data, 10, parseInt(params.pagenumber))
                    return { success: true, data: paginatedMergedArray, count:responseData.data.length}
                }else {
                    return { success: false, data: [], count: 0 }
                }
            }else{
                return {success: true , data : responseData.data, count: 0};
            }
        } else {
            return {success: false , data : []};
        }
    } catch (error) {
        return {success: false , data : [], message : error};
    }
};

let progressionActivitiesData = async (params) => {
    try {
        var getProgressionCount = {
            database: 'user',
            model: 'user_uploaded_doc',
            docType: 1,
            query:   [
                {$match:{ "user_id": params.userId, 
                // 'projectActivity.course_id': params.courseId, 
                // 'files.course_id': params.courseId, 'performActivity.course_id': params.courseId
            }},
                {$facet: {
                        project_total: [
                            {$unwind: "$projectActivity" },
                            {$match: { 'projectActivity.course_id': params.courseId } },
                            {$count: 'project_total'}
                        ],
                        project_completed: [
                            {$unwind: "$projectActivity" },
                            {$match: {'projectActivity.course_id': params.courseId,'projectActivity.submit_status': { $in: ["submit","ontime","late"] } } },
                            {$count: 'project_completed' }
                        ],
                        assignment_total: [
                            {$unwind: "$files" },
                            {$match: { 'files.course_id': params.courseId } },
                            {$count: 'assignment_total'}
                        ],
                        assignment_completed: [
                            {$unwind: "$files" },
                            {$match: {'files.course_id': params.courseId,'files.submit_status': { $in: ["ontime","late"] } } },
                            {$count: 'assignment_completed' }
                        ],
                        perform_total: [
                            {$unwind: "$performActivity" },
                            {$match: { 'performActivity.course_id': params.courseId } },
                            {$count: 'perform_total'}
                        ],
                        perform_completed: [
                            {$unwind: "$performActivity" },
                            {$match: {'performActivity.course_id': params.courseId,'performActivity.submit_status': { $in: ["submitted","graded"] } } },
                            {$count: 'perform_completed' }
                        ],
                    }
                },
                {$project: {
                        project_total: { $arrayElemAt: ['$project_total.project_total', 0] },
                        project_completed: { $arrayElemAt: ['$project_completed.project_completed', 0] },
                        assignment_total: { $arrayElemAt: ['$assignment_total.assignment_total', 0] },
                        assignment_completed: { $arrayElemAt: ['$assignment_completed.assignment_completed', 0] },
                        perform_total: { $arrayElemAt: ['$perform_total.perform_total', 0] },
                        perform_completed: { $arrayElemAt: ['$perform_completed.perform_completed', 0] },
                    }
                }
            ]
        };
        
        let progessionCountData = await invoke.makeHttpCall("post", "aggregateData", getProgressionCount);
         
        if(!progessionCountData.data[0].project_total){
            progessionCountData.data[0].project_total = 0
        }
        if(!progessionCountData.data[0].project_completed){
            progessionCountData.data[0].project_completed = 0
        }
        if(!progessionCountData.data[0].assignment_total){
            progessionCountData.data[0].assignment_total = 0
        }
        if(!progessionCountData.data[0].assignment_completed){
            progessionCountData.data[0].assignment_completed = 0
        }
        if(!progessionCountData.data[0].perform_total){
            progessionCountData.data[0].perform_total = 0
        }
        if(!progessionCountData.data[0].perform_completed){
            progessionCountData.data[0].perform_completed = 0
        }
        // var getliveclassroomCount = {
        //     database: 'course',
        //     model: 'batch_details',
        //     docType: 1,
        //     query: [
        //         {
        //             $match: {
        //                 "course_details.id": params.courseId,
        //                 "user_details.id": params.userId
        //             }
        //         },
        //         {
        //             $lookup: {
        //                 from: "activity_details",
        //                 localField: "batchid",
        //                 foreignField: "batchid",
        //                 as: "activity_details"
        //                 }
        //         },
        //         {
        //             $project:{"activity_details":1}
        //         },
        //         {
        //             $unwind:{ "path": "$activity_details", "preserveNullAndEmptyArrays": true }
        //         },
        //         {
        //             $match: {
        //                 "activity_details.courseid": params.courseId
        //             }
        //         },
        //         {
        //             $unwind:{ "path": "$activity_details.moduledetails","preserveNullAndEmptyArrays": true}
        //         },
        //         {
        //             $unwind: { "path": "$activity_details.moduledetails.topicdetails",preserveNullAndEmptyArrays: true }
        //         },
        //         {
        //             $facet: {
        //                 liveclassroom_total: [
        //                     { $match: { 'activity_details.moduledetails.topicdetails.activitytype': 'Live Classroom' } },
        //                     { $count: 'liveclassroom_total' }
        //                 ],
        //                 liveclassroom_completed: [
        //                     { $match: { 'activity_details.moduledetails.topicdetails.attendencedetails.UserId': params.userId,'activity_details.moduledetails.topicdetails.attendencedetails.Attendence': 'Yes' } },
        //                     { $count: 'liveclassroom_completed' }
        //                 ]
        //             }
        //         },
        //         {
        //             $project: {
        //                 liveclassroom_total: { $arrayElemAt: ['$liveclassroom_total.liveclassroom_total', 0] },
        //                 liveclassroom_completed: { $arrayElemAt: ['$liveclassroom_completed.liveclassroom_completed', 0] }
        //             }
        //         }
        //     ]
        // };
        var getliveclassroomCount = {
            database: 'course',
            model: 'activity_details',
            docType: 1,
            query: [
                { $match: { courseid: params.courseId, "moduledetails.topicdetails.courseid": params.courseid ,"moduledetails.topicdetails.learners.id": params.userId } },
                {
                    $unwind: { "path": "$moduledetails", "preserveNullAndEmptyArrays": true }
                },
                {
                    $unwind: { "path": "$moduledetails.topicdetails", preserveNullAndEmptyArrays: true }
                },
                // {
                //     $match: { "moduledetails.topicdetails.learners.id": params.userId }
                // },
                {
                    $facet: {
                        liveclassroom_total: [
                            { $match: { 'moduledetails.topicdetails.activitytype': 'Live Classroom',"moduledetails.topicdetails.courseid": params.courseId
                        } },
                            { $count: 'liveclassroom_total' }
                        ],
                        liveclassroom_completed: [
                            { $match: { 'moduledetails.topicdetails.attendencedetails.UserId': params.userId, 'moduledetails.topicdetails.attendencedetails.Attendence': 'Yes' } },
                            { $count: 'liveclassroom_completed' }
                        ]
                    }
                },
                {
                    $project: {
                        liveclassroom_total: { $arrayElemAt: ['$liveclassroom_total.liveclassroom_total', 0] },
                        liveclassroom_completed: { $arrayElemAt: ['$liveclassroom_completed.liveclassroom_completed', 0] }
                    }
                }
            ]
        }
        let liveclassroomCountDetails = await invoke.makeHttpCall('post', 'aggregateData', getliveclassroomCount);
        if(!liveclassroomCountDetails.data[0].liveclassroom_total){
            progessionCountData.data[0].liveclassroom_total = 0
        }else{
            progessionCountData.data[0].liveclassroom_total = liveclassroomCountDetails.data[0].liveclassroom_total
        }
        if(!liveclassroomCountDetails.data[0].liveclassroom_completed){
            progessionCountData.data[0].liveclassroom_completed = 0
        }else{
            progessionCountData.data[0].liveclassroom_completed = liveclassroomCountDetails.data[0].liveclassroom_completed
        }
        
        if(progessionCountData.data && progessionCountData.data.length>0){
            return {success: true , data : progessionCountData.data};
        }else{
            return {success: true , data : []};
        }
    } catch (error) {
        return {success: false , data : [], message : error};
    }
};

let selfLearningdatabyUserId = async (params) => {
    try {
        if(params.type == 'module'){
            var getSelflearningdata = {
                database: 'user',
                model: 'player_module_dtl',
                docType: 1,
                query:   [
                    {$match:{ "user_id": params.userId,'course_id': params.courseId}},
                    {$unwind: "$module"},
                    {$facet: {
                            total: [
                                {$count: 'total'}
                            ],
                            completed: [
                                {$match: {'module.status': 'Passed' } },
                                {$count: 'completed'}
                            ],
                            inprogress: [
                                {$match: {'module.status': 'process' } },
                                {$count: 'inprogress'}
                            ],
                            yettostart: [
                                {$match: {'module.status':{$exists:false}}},
                                {$count: 'yettostart'}
                            ]
                        }
                    },
                    {$project: {
                            total: { $arrayElemAt: ['$total.total', 0] },
                            completed: { $arrayElemAt: ['$completed.completed', 0] },
                            inprogress: { $arrayElemAt: ['$inprogress.inprogress', 0] },
                            yettostart: { $arrayElemAt: ['$yettostart.yettostart', 0] },
                        }
                    }
                ]
            };
        }else{
            var getSelflearningdata = {
                database: 'user',
                model: 'player_module_dtl',
                docType: 1,
                query:  [
                    {
                      '$match': {
                        'user_id': params.userId, 
                        'course_id': params.courseId
                      }
                    }, {
                      '$unwind': '$module'
                    }, 
                    {"$match":{"module.week":{"$ne": "100"}}},
                    {
                      '$lookup': {
                        'from': 'player_topic_dtl', 
                        'let': {
                          'batchid': '$batchid', 
                          'moduleid': '$module.id', 
                          'userid': '$user_id', 
                          'courseid': '$course_id'
                        }, 
                        'pipeline': [
                          {
                            '$match': {
                              '$and': [
                                {
                                  '$expr': {
                                    '$eq': [
                                      '$user_id', '$$userid'
                                    ]
                                  }
                                }, {
                                  '$expr': {
                                    '$eq': [
                                      '$course_id', '$$courseid'
                                    ]
                                  }
                                }, {
                                  '$expr': {
                                    '$eq': [
                                      '$batchid', '$$batchid'
                                    ]
                                  }
                                }, {
                                  '$expr': {
                                    '$eq': [
                                      '$module_id', '$$moduleid'
                                    ]
                                  }
                                }
                                // ,
                                // {
                                //     '$expr': {
                                //       '$ne': [
                                //         '$topic.topic_name', 'Internal Assessment 1'
                                //       ]
                                //     }
                                //   }
                              ]
                            }
                          },
                        //   {"$match":{"topic.topic_name": {'$ne': 'Internal Assessment 1'}}}
                        ], 
                        'as': 'topicDetails'
                      }
                    }, {
                      '$group': {
                        '_id': {
                          'user_id': '$user_id', 
                          'feedback_status': '$feedback_status', 
                          'course_percentage': '$course_percentage', 
                          'status': '$status', 
                          'location': '$location', 
                          'course_id': '$course_id', 
                          'updated_on': '$updated_on', 
                          'startCourseTimeStamp': '$startCourseTimeStamp', 
                          'lastTopic': '$lastTopic', 
                          'course_name': '$course_name', 
                          'version': '$version', 
                          'topicIndex': '$topicIndex', 
                          'moduleIndex': '$moduleIndex', 
                          'resume_topic': '$resume_topic'
                        }, 
                        'module': {
                          '$addToSet': {
                            'id': '$module.id', 
                            'modulestatus': '$module.modulestatus', 
                            'module_name': '$module.module_name', 
                            'week': '$module.week', 
                            'topicdetails': '$topicDetails'
                          }
                        }
                      }
                    }, {
                      '$unwind': {
                        'path': '$module', 
                        'preserveNullAndEmptyArrays': true
                      }
                    }, {
                      '$unwind': {
                        'path': '$module.topicdetails', 
                        'preserveNullAndEmptyArrays': true
                      }
                    }, {
                      '$facet': {
                        'total': [
                          {
                            '$count': 'total'
                          }
                        ], 
                        'completed': [
                          {
                            '$match': {
                              'module.topicdetails.topic.status': 'Passed'
                            }
                          }, {
                            '$count': 'completed'
                          }
                        ], 
                        'inprogress': [
                          {
                            '$match': {
                              'module.topicdetails.topic.status': 'process'
                            }
                          }, {
                            '$count': 'inprogress'
                          }
                        ], 
                        'yettostart': [
                          {
                            '$match': {
                              'module.topicdetails.topic.status': {
                                '$exists': false
                              }
                            }
                          }, {
                            '$count': 'yettostart'
                          }
                        ]
                      }
                    }, {
                      '$project': {
                        'total': {
                          '$arrayElemAt': [
                            '$total.total', 0
                          ]
                        }, 
                        'completed': {
                          '$arrayElemAt': [
                            '$completed.completed', 0
                          ]
                        }, 
                        'inprogress': {
                          '$arrayElemAt': [
                            '$inprogress.inprogress', 0
                          ]
                        }, 
                        'yettostart': {
                          '$arrayElemAt': [
                            '$yettostart.yettostart', 0
                          ]
                        }
                      }
                    }
                  ]
            };
        }
        // console.log(JSON.stringify(getSelflearningdata.query))
        let Selflearningdata = await invoke.makeHttpCall("post", "aggregateData", getSelflearningdata);
        if(Selflearningdata.data[0].total){
            if(Selflearningdata.data[0].completed){
                Selflearningdata.data[0].completed = Selflearningdata.data[0].completed/Selflearningdata.data[0].total*100
            }else{
                Selflearningdata.data[0].completed = 0
            }
            if(Selflearningdata.data[0].inprogress){
                Selflearningdata.data[0].inprogress = Selflearningdata.data[0].inprogress/Selflearningdata.data[0].total*100
            }else{
                Selflearningdata.data[0].inprogress = 0
            }
            if(Selflearningdata.data[0].yettostart){
                Selflearningdata.data[0].yettostart = Selflearningdata.data[0].yettostart/Selflearningdata.data[0].total*100
            }else{
                Selflearningdata.data[0].yettostart = 0
            }
            Selflearningdata.data[0].total = 100
        }else{
            Selflearningdata.data[0].completed = 0
            Selflearningdata.data[0].inprogress = 0
            Selflearningdata.data[0].yettostart = 0
        }
        if(Selflearningdata.data && Selflearningdata.data.length>0){
            let MathArray = [Selflearningdata.data[0].completed,Selflearningdata.data[0].yettostart,Selflearningdata.data[0].inprogress];
            if(MathArray[0] !== 0 && MathArray[1] !== 0 && MathArray[2] !== 0 ){
            let roundoffvalue = calculateRoundOff(MathArray,100);
            Selflearningdata.data[0].completed = roundoffvalue[0]
            Selflearningdata.data[0].yettostart = roundoffvalue[1]
            Selflearningdata.data[0].inprogress = roundoffvalue[2]
            }else{
                Selflearningdata.data[0].completed = Math.round(Selflearningdata.data[0].completed)
                Selflearningdata.data[0].yettostart = Math.round(Selflearningdata.data[0].yettostart)
                Selflearningdata.data[0].inprogress = Math.round(Selflearningdata.data[0].inprogress)
    
            }

            return {success: true , data : Selflearningdata.data};
        }else{
            return {success: true , data : []};
        }
    } catch (error) {
        return {success: false , data : [], message : error};
    }
};

function calculateRoundOff(l, target) {
    var off = target - _.reduce(l, function(acc, x) { return acc + Math.round(x) }, 0);
    return _.chain(l).
            // sortBy(function(x) { return Math.round(x) - x }).
            map(function(x, i) { return Math.round(x) + (off > i) - (i >= (l.length + off)) }).
            value();
}

let weekWiseCourseChart = async (params)=>{
    try{
        let getBatchDetailsData = {
            database: 'course',
            model: 'batch_details',
            docType: 1,
            query: [
                {
                  '$match': {
                    'user_details.id': params.userId, 
                    'isEnable': false
                  }
                }, {
                  '$group': {
                    '_id': '$batchid', 
                    'batchid': {
                      '$push': '$batchid'
                    }
                  }
                }
              ]
        }
    let getBatchStatus = await invoke.makeHttpCall("post", "aggregateData", getBatchDetailsData);
    if(getBatchStatus.data.length > 0){

    weekDate1 = moment(params.startDate).add(5,"hours").toISOString()
    weekDate1 = moment(weekDate1).add(30,"minutes").toISOString()
    weekDate2 = moment(params.startDate).add(7,'days').toISOString()
    weekDate2 = moment(weekDate2).add(5,"hours").toISOString()
    weekDate2 = moment(weekDate2).add(30,"minutes").toISOString()
    //let match1 = { $match: { user_id:params.userId } }
    let match2 = { $match: { } }
    if(typeof params.courseId !== 'undefined' && params.courseId !== ''){
        //match1.$match.course_dtl = { $elemMatch:{ course_id:params.courseId } }
        match2.$match = { "course_id":params.courseId }
    }

    var getweekWiseCourseChartData = {
        database: 'user',
        model: 'playerlog',
        docType: 1,
        query:   [
            { $match: { user_id:params.userId,batchid:{$in:getBatchStatus.data[0].batchid}} },
            match2,
            { $unwind:{ path:"$log", includeArrayIndex: "arrayIndex"}},
            { $project:{ "session":"$log.playedtime","course_id":"$course_id",arrayIndex:1 } },
            { $unwind: "$session"},
            { $addFields: { "session.start2":{ $add:[{$toDate:"$session.start"},330*60000]}}},
            { $addFields: { "session.start3":{ $dateToString: { format:"%Y-%m-%d", date: { $add:[{$toDate:"$session.start"},330*60000] } }}} },
            { $match: { "session.sessiontime":{ $exists: true }}},
            //{ $match: { "session.start3":{ $gte:weekDate1,$lt:weekDate2 }}},
            { $sort: { "session.start2":-1 }},
            { $addFields: { "session.convstartdatestr":{ $toString:"$session.start2"}}},{"$match":{"session.convstartdatestr":{"$gte":weekDate1,"$lt":weekDate2}}},
            { $group: { _id:{ arrayIndex:"$arrayIndex", date:"$session.start3","course_id":"$course_id","topic":"$session.topic" },sessiontime:{ $first:"$session.sessiontime"},sessiondate:{ $first:"$session.start3"},sessiondatetime:{ $first:"$session.start2"}}},
            //{ $group: { _id:{ date:"$session.start3","course_id":"$course_id","topic":"$session.topic" },sessiontime:{ $first:"$session.sessiontime"},sessiondate:{ $first:"$session.start3"},sessiondatetime:{ $first:"$session.start2"}}},
            { $addFields:{ "sessiontime2": { $dateToString:{ format:"%H:%M:%S", date:"$sessiondatetime"}}}},
            { $project:{ _id:0 }}
          ]
    };
    // console.log(JSON.stringify(getweekWiseCourseChartData.query))
    let weekWiseCourseChartdata = await invoke.makeHttpCall("post", "aggregateData", getweekWiseCourseChartData);
    if(weekWiseCourseChartdata.data){
        const resData = weekWiseCourseChartdata.data
            const outArray = []
                let weekDate = ''
                let seconds;
                let checkDateInArr
                let totalMinutes = 0;
                let dayHour, dayMinutes, dayString
                for(let b=0; b<7; b++){                    
                    weekDate = moment(params.startDate).add(b,'days').format('YYYY-MM-DD')
                    checkDateInArr = resData.some(el=>el.sessiondate === weekDate)
                    if(checkDateInArr){
                        seconds = 0;
                        resData.forEach(item=>{
                            var sessionSecond = 0
                            if(item.sessiondate === weekDate) {
                                sessionSecond = moment.duration(item.sessiontime).asSeconds()
                                dateSecond = moment.duration(item.sessiontime2).asSeconds()
                                sessionSecond = (sessionSecond < dateSecond) ? sessionSecond: dateSecond
                                seconds += sessionSecond                                
                            }
                         })
if(params.type == 'allcourse'){ 
    dayHour = Math.floor(Math.floor(seconds/60)/60)
    dayMinutes = Math.floor(seconds/60)%60
    dayString = (dayHour == 0) ? `${dayMinutes}min` : `${dayHour}hr ${dayMinutes}min`
    outArray.push({day:moment(weekDate).format('dddd').substring(0,3),hours:(Math.floor(seconds/60)/60).toFixed(2),hourString:dayString})
}else{
    outArray.push({day:moment(weekDate).format('dddd').substring(0,3),minutes:Math.floor(seconds/60)})    
}
totalMinutes += Math.floor(seconds/60)
                    }else{
                        if(params.type == 'allcourse'){
                            outArray.push({day:moment(weekDate).format('dddd').substring(0,3),hours:0,hourString:"0min"})
                         }else{
                            outArray.push({day:moment(weekDate).format('dddd').substring(0,3),minutes:0})
                         }                        
                    }
                }                
                    const hours = Math.floor(totalMinutes/60)
                    const minutes = totalMinutes%60
                
                return { success: true, data: { chartdata:outArray,totalhoursSpend: hours+'hr '+minutes+'min'}, message: "Week wise time spend chart data" }
    }else{
        return { success: false, message: "No data found"}
    }
}else{
    return { success: false, message: "No data found"}
}
    }catch(err){
        return { success:false, message:err }
    }
}

// This function help to get current week of course and total planned week by Batch start and end date 
function getcurrentWeek(batch_start_date,batch_end_date,flag){
    var batchstart,currentDate,dateDiff,curweek,actualweek;
    if(flag){
        curweek    = checkWeekStatus(batch_start_date,moment().format('YYYY-MM-DD'));
        actualweek = checkWeekStatus(batch_start_date,batch_end_date)
        if(curweek <= actualweek){
            return curweek
        }
        if(curweek >= actualweek){
            return actualweek
        }
    }

    if(!flag){
        return checkWeekStatus(batch_start_date,batch_end_date)
    }

    function checkWeekStatus(start,inputDate){
        batchstart = moment(start).format('YYYY-MM-DD');
        currentDate = moment(inputDate).format('YYYY-MM-DD');
        dateDiff = moment(currentDate).diff(batchstart)/86400000;
        return Math.ceil(dateDiff/7);
    }
}

let overAllCourseProgressByUserId = async(params) => {
  params.startDate = moment(params.startDate).toISOString()
  params.endDate = moment(params.endDate).toISOString()

  try{
    let getBatchDetailsData = {
        database: 'course',
        model: 'batch_details',
        docType: 1,
        query:  [
            {
              '$match': {
                'user_details.id': params.userId, 
                'isEnable': false
              }
            }, {
              '$group': {
                '_id': '$batchid', 
                'batchid': {
                  '$push': '$batchid'
                }
              }
            }
          ]
    }
let getBatchStatus = await invoke.makeHttpCall("post", "aggregateData", getBatchDetailsData);
if(getBatchStatus.data.length > 0){
  var overAllCourse = {
    database: 'user',
    model: 'player_module_dtl',
    docType: 1,
    query: [
        {
          '$match': {
            'user_id': params.userId , batchid:{$in:getBatchStatus.data[0].batchid}
          }
        }, {
          '$addFields': {
            'startCourse': {
              '$toString': '$startCourseTimeStamp'
            }
          }
        }, {
          '$addFields': {
            'endCourse': {
              '$toString': '$endCourseTimeStamp'
            }
          }
        }, {
          '$match': {
            'startCourse': {
              '$gte': params.startDate, 
              '$lte': params.endDate
            }
          }
        }, {
          '$unwind': {
            'path': '$module', 
            'preserveNullAndEmptyArrays': true
          }
        }, {
          '$lookup': {
          from: "player_topic_dtl",
          let: { batchid: "$batchid",moduleid:"$module.id",userid:"$user_id",courseid:"$course_id" },
          pipeline: [
          { $match: { 
            $and: [{ $expr: { $eq: ["$user_id", "$$userid"] } },{ $expr: { $eq: ["$course_id", "$$courseid"] } }, { "$expr": { "$eq": ["$batchid", "$$batchid"] } },
          { "$expr": { "$eq": ["$module_id", "$$moduleid"] } }] } },
          ],
          as: "topicDetails"}
        },
        {
            '$group': {
            '_id': '$course_id',
            'modules': {
            '$push': {
            'module': '$module',
            'topic': '$topicDetails'
            }
            },
            'course_percentage': {
            '$first': '$course_percentage'
            },
            'course_name': {
            '$first': '$course_name'
            },
            'status': {
            '$first': '$status'
            }
            }
            }
      ]
};
// console.log(JSON.stringify(overAllCourse.query))
let responseData = await invoke.makeHttpCall("post", "aggregateData", overAllCourse);
if(responseData.data){
    let manupulatedData = [];    
    responseData.data.forEach(function(element, idx, array){
        let overAllCourseDetails = {
            coursePercentage:0,
            status:"",
            module:{
                totalCount:0,
                completedCount:0
            },
            topic:{
                totalCount:0,
                completedCount:0
            },
            project:{
                totalCount:0,
                completedCount:0
            },
            perform:{
                totalCount:0,
                completedCount:0
            },
            assignment:{
                totalCount:0,
                completedCount:0
            },
            liveclassroom:{
                totalCount:0,
                completedCount:0
            }    
        }        
    
        overAllCourseDetails.courseName = element.course_name,
        overAllCourseDetails.courseId = element.course_id,
        overAllCourseDetails.coursePercentage = Math.round(element.course_percentage),
        overAllCourseDetails.colourCode = element.course_percentage > 50 ? '#56B35A' : ' #FFB74D',
        overAllCourseDetails.status = element.status,
        overAllCourseDetails.module.totalCount = element.modules.length
        element.modules.forEach(function(iterator, idx, array){
            if (iterator.module.module_name && iterator.module.status == 'Passed') {
                overAllCourseDetails.module.completedCount = overAllCourseDetails.module.completedCount + 1
            }
            overAllCourseDetails.topic.totalCount + iterator.topic.length
            iterator.topic.forEach(function(item,index,data){
                if (item.topic.topic_name && item.topic.status == 'Passed') {
                    overAllCourseDetails.topic.completedCount = overAllCourseDetails.topic.completedCount + 1
                }
                if(item.topic.topic_name !== undefined){
                    overAllCourseDetails.topic.totalCount = overAllCourseDetails.topic.totalCount + 1
                }
            })

        })    
        manupulatedData.push(overAllCourseDetails)

   });
    return { success: true, message: "",data:manupulatedData}
}else{
    return { success: false, message: "No data found",data:[]}
}
}else{
    return { success: false, message: "No data found",data:[]}
}
}catch(err){
    return { success:false, message:err }
}

}

let learnerenrolleddashboarddata_v2 = async (data) => {
    try {
        var ongoing_courses = [];
        var completed_courses = [];
        var all_courses = [];
        var enrolled_course_details = [];
        var postdata = {
            database: 'course',
            model: 'user_course_mapping',
            docType: 1,
            query: [{ $match: { user_id: data.user_obj_id } },
            {
                $lookup: {
                    from: "courses",
                    let: { products: "$course_id" },
                    pipeline: [
                        { $match: { $and: [{ $expr: { $in: ["$course_id", "$$products"] } }, { "$expr": { "$eq": ["$is_published", true] } }, { "$expr": { "$eq": ["$is_active", true] } }] } },
                    ],
                    as: "enrolled_course_details"
                }
            }
        ]
        };
        let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
            if (responsedata.data.length > 0) {
                var playerstatus = {
                    database: 'user',
                    model: 'player_module_dtl',
                    docType: 1,
                    query: { "user_id": data.user_id,batchid:{$exists:false},course_id:{$in:responsedata.data[0].course_id}}
                }
                let playerdata = await invoke.makeHttpCall("post", "readData", playerstatus);
                var getmastercoursedetails = {
                    database: 'wca',
                    model: 'module_details',
                    docType: 1,
                    query:[
                        {'$match': {'courseid': {'$in': responsedata.data[0].course_id}}}, 
                        {'$unwind': {'path': '$coursedetails','preserveNullAndEmptyArrays': true }}, 
                        {'$addFields': {'link': {'$arrayElemAt': ['$coursedetails.moduledetails.link', 0]}, 
                            'course_id':"$courseid",
                            'checklevel': { '$cond': {'if': {'$ifNull': [ '$coursedetails.module', false]}, 
                                'then': true, 
                                'else': false
                              }}}}, 
                        {'$group': {'_id': '$courseid', 
                            'checklevel': {'$first': '$checklevel'}, 
                            'link': {'$first': '$link'}, 
                            'course_id': {'$first': '$courseid' }
                          }},
                        {'$project': {
                            '_id': 0, 
                            'course_id': 1, 
                            'checklevel': 1, 
                            'link': 1
                          }
                        }
                      ]
                }
                var getmasterCoursedata = await invoke.makeHttpCall("post", "aggregateData", getmastercoursedetails);
                if(playerdata.data.length != 0){
                    for (const iterator of playerdata.data) {
                        iterator.link = iterator.resume_topic?iterator.resume_topic:getmasterCoursedata.data.filter(item => item.course_id == iterator.course_id)[0].link
                        iterator.checklevel =  getmasterCoursedata.data.filter(item => item.course_id == iterator.course_id)[0].checklevel
                        iterator.course_img_url =  responsedata.data[0].enrolled_course_details.filter(item => item.course_id == iterator.course_id)[0].course_img_url
                        iterator.course_name =  responsedata.data[0].enrolled_course_details.filter(item => item.course_id == iterator.course_id)[0].course_name
                        iterator.course_description =  responsedata.data[0].enrolled_course_details.filter(item => item.course_id == iterator.course_id)[0].course_description
                        iterator.course_type =  responsedata.data[0].enrolled_course_details.filter(item => item.course_id == iterator.course_id)[0].course_type
                        iterator.image_self_paced_learning_time =  responsedata.data[0].enrolled_course_details.filter(item => item.course_id == iterator.course_id)[0].courseMetaData.self_learning_duration
                        iterator.progress_class = progressCircleClass(toInteger(iterator.course_percentage))
                        if(typeof data.userOrigin != undefined && data.userOrigin == "FSP"){
                        iterator.fspCompletionSyncFlag = await checkFspCompletionStatus(data,iterator.course_id)
                        }else{
                            iterator.fspCompletionSyncFlag = false   
                        }
                        if(iterator.status == "completed"){
                            iterator.course_status = "completed";
                            completed_courses.push(iterator);
                        }else if(iterator.status == "incomplete"){
                            iterator.course_status = "incomplete";
                            ongoing_courses.push(iterator);
                        }else if(iterator.status == "suspend"){
                            iterator.course_status = "suspend";
                            ongoing_courses.push(iterator);
                        }else{
                            iterator.course_status = "start"; 
                            ongoing_courses.push(iterator);               
                        }
                        all_courses.push(iterator);
                    }
                }else{
                    enrolled_course_details = [];
                }
            }else{
                enrolled_course_details = [];
            }
        if(data.request_type == "ongoing"){
            enrolled_course_details = ongoing_courses
        }
        if(data.request_type == "completed"){
            enrolled_course_details = completed_courses
        }
        if(data.request_type == "all"){
            enrolled_course_details = all_courses
        }
        var sort_array = _.orderBy(enrolled_course_details, ['order'],['asc']);
        var response = {
            enrolled_course_details: sort_array,
            ongoing_count: ongoing_courses.length,
            completed_count: completed_courses.length,
            all_count: all_courses.length
        }
        return response
    } catch (error) {
        return error
    }
};
let checkFspCompletionStatus = async (data, courseId) => {
    try {
        var postdata2 = {
            database: 'user',
            model: 'apiLogs',
            docType: 1,
            query: { apiCall: "fspXAPI",success: "true","apiReq.email": data.email,"apiReq.courseId": courseId}
        };
        let getApilogsDtl = await invoke.makeHttpCall("post", "readData", postdata2);
        if (getApilogsDtl && getApilogsDtl.data.length > 0) {
            return true
        } else {
            return false
        }
    } catch (error) {
        error = error.message ? error.message :error
        return { success:false, message:error }
    }
}
function progressCircleClass(splearning){
    return splearning<= 40?"start":splearning<= 70?"midway":"end"
} 
module.exports = {
    // learnerDashboard,
    learnerdashboarddata,
    learnerenrolleddashboarddata,
    liveClassRoomData,
    progressionActivitiesData,
    selfLearningdatabyUserId,
    weekWiseCourseChart,
    overAllCourseProgressByUserId,
    learnerenrolleddashboarddata_v2,
    checkFspCompletionStatus
}