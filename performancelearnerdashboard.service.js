const invoke = require("../../lib/http/invoke");
var _ = require('lodash');
var moment = require('moment');
var momentTime = require('moment-timezone');

let getJobRoleDataForCourse = async (params) => {
    try {
        var getJobRoleMapped = {
            database: 'course',
            model: 'batch_details',
            docType: 1,
            query: [{
                $match: {
                    "user_details.id": params.user_id , "course_details.id": { $exists: true }
                }
            }
            ]
        };
        let getJobRoleMappedData = await invoke.makeHttpCall("post", "aggregateData", getJobRoleMapped);
        // console.log("getJobRoleMappedData->", getJobRoleMappedData.data)
        if (getJobRoleMappedData && getJobRoleMappedData.data && getJobRoleMappedData.data.length) {
            return { success: true, data: getJobRoleMappedData.data };
        } else {
            return { success: false };
        }
    } catch (err) {
        return  { success: false };
    }
}


// NEW PERFORMANCE API CALL
let learner_dashboard_count = async (data) => {
    try {
        let jobRoleMappedData = [];
        if (data.jobroleCategoryId) {
            let jobroleDataForCourse = await getJobRoleDataForCourse(data) // ----- for job role filter course
            if (jobroleDataForCourse && jobroleDataForCourse.success && jobroleDataForCourse.data && jobroleDataForCourse.data.length) {
                jobroleDataForCourse.data.map(function (myObj) {
                    jobRoleMappedData.push(...myObj.course_details)
                });
            }
        }

        var check_data = {
            database: 'user',
            model: 'player_module_dtl',
            docType: 1,
            query: [
                { $match: { "user_id": data.user_id, "status": "completed" } },
                // { $unwind: { "path": "$course_dtl", "preserveNullAndEmptyArrays": true } },
                // { $match: { "user_id": data.user_id, "course_dtl.status": "completed" } },
                { $group: { _id: "null", "course_id": { "$addToSet": "$course_id" } } },
                { $project: { "course_id": "$course_id", "_id": 0 } }
            ]
        };
        var get_player_course = await invoke.makeHttpCall("post", "aggregateData", check_data);
        var match_course;
        if (get_player_course.data[0]) {
            if (get_player_course.data[0].course_id != undefined) {
                match_course = get_player_course.data[0].course_id;
            } else {
                match_course = [''];
            }
        } else {
            match_course = [''];
        }
        let allMatchArray = [
            { $expr: { $in: ["$course_id", "$$products"] } },
             { "$expr": { "$eq": ["$is_published", true] } }, 
             { "$expr": { "$eq": ["$is_active", true] } }
            ];
            if(data && data.jobroleCategoryId) allMatchArray.push({"super_sub_category_id":data.jobroleCategoryId})

            var all_postingdata = {
                database: 'course',
                model: 'batch_details',
                docType: 1,
                query: [
                    {
                        $match: {
                            "user_details.id": data.user_id,
                            "isEnable" : false
                        }
                    },
                    { $addFields: { batchstart: { $dateToString: { format: "%Y-%m-%d", date: "$batchstartdate" } }, batchend: { $dateToString: { format: "%Y-%m-%d", date: "$batchenddate" } } } },
                    {
                        $lookup: {
                            from: "courses",
                            let: { products: "$course_details.id" },
                            pipeline: [
                                { $match: { $and: allMatchArray } },
                            ],
                            as: "batch_course_details"
                        }
                    }
                ]
            };
            var all_data = await invoke.makeHttpCall("post", "aggregateData", all_postingdata);
            var all_batch_details = all_data.data
            var all_count;
            if (all_batch_details.length > 0) {
                var all_course_dtl_arr = [];
                for (const iterator_1 of all_batch_details) {
                    for (const iterator_2 of iterator_1.batch_course_details) {
                        if (iterator_2.course_id != undefined) {
                            if (all_course_dtl_arr.includes(iterator_2) == false) {
                        // --------------- job role filter ---------------------------- 
                        // let isAllJobRoleCourse = true;
                        // if (data.jobroleCategoryId && jobRoleMappedData && jobRoleMappedData.length) {
                        //     var allCheckForJobRole = _.find(jobRoleMappedData, { id: iterator_2.course_id, jobRoleId: data.jobroleCategoryId })
                        //     if (!allCheckForJobRole) {
                        //         isAllJobRoleCourse = false;
                        //     }
                        // }
                        // if (isAllJobRoleCourse) {
                            let isAllJobRoleCourse = false;
                            if(data.jobroleCategoryId && iterator_2.super_sub_category_id && iterator_2.super_sub_category_id.length) {
                                let allCheckForJobRole = iterator_2.super_sub_category_id.filter(val => {return val == data.jobroleCategoryId})
                                if(allCheckForJobRole && allCheckForJobRole.length) isAllJobRoleCourse = true
                            }
                            if (isAllJobRoleCourse || !data.jobroleCategoryId || data.jobroleCategoryId == 'all') {
                        // --------------- job role filter ----------------------------
                            if(iterator_2.course_division != 'stepenglish'){
                                all_course_dtl_arr.push(iterator_2);
                            }    
                        }
                            }
                        }
                    }
                }
                const key3 = "course_id";
                const all_arr = [...new Map(all_course_dtl_arr.map(item =>
                    [item[key3], item])).values()];
                all_count = all_arr.length
            }
            else {
                all_count = 0
            }
            
             let completedMatchArray = [
                { $expr: { $in: ["$course_id", match_course] } },
                 { "$expr": { "$eq": ["$is_published", true] } },
                  { "$expr": { "$eq": ["$is_active", true] } }]

                  if(data && data.jobroleCategoryId) completedMatchArray.push({"super_sub_category_id":data.jobroleCategoryId})

            var completed_postingdata = {
                database: 'course',
                model: 'batch_details',
                docType: 1,
                query: [
                    {
                        $match: {
                            "user_details.id": data.user_id, course_details:{ $elemMatch:{course_division: { $ne: "stepenglish"}}},
                            "isEnable" : false
                        }
                    },
                    { $addFields: { batchstart: { $dateToString: { format: "%Y-%m-%d", date: "$batchstartdate" } }, batchend: { $dateToString: { format: "%Y-%m-%d", date: "$batchenddate" } } } },
                    {
                        $lookup: {
                            from: "courses",
                            let: { products: "$course_details.id" },
                            pipeline: [
                                { $match: { $and: completedMatchArray } },
                            ],
                            as: "batch_course_details"
                        }
                    },
                    { $unwind: { "path": "$course_details", "preserveNullAndEmptyArrays": true } },
                    { $match: { "course_details.id": { $in: match_course } } }
                ]
            };
            var completed_data = await invoke.makeHttpCall("post", "aggregateData", completed_postingdata);
            var completed_batch_details = completed_data.data;
            var comp_count;
            if (completed_batch_details.length > 0) {
                var completed_course_arr = [];
                for (const iterator_1 of completed_batch_details) {
                    for (const iterator_2 of iterator_1.batch_course_details) {
                        if (iterator_2.course_id != undefined) {

                            if (completed_course_arr.includes(iterator_2) == false) {
                         // --------------- job role filter ---------------------------- 
                        // let isCompletedJobRoleCourse = true;
                        // if (data.jobroleCategoryId && jobRoleMappedData && jobRoleMappedData.length) {
                        //     var completedCheckForJobRole = _.find(jobRoleMappedData, { id: iterator_2.course_id, jobRoleId: data.jobroleCategoryId })
                        //     if (!completedCheckForJobRole) {
                        //         isCompletedJobRoleCourse = false;
                        //     }
                        // }
                        // if (isCompletedJobRoleCourse) {

                            let isCompletedJobRoleCourse = false;
                            if(data.jobroleCategoryId && iterator_2.super_sub_category_id && iterator_2.super_sub_category_id.length) {
                                let completedCheckForJobRole = iterator_2.super_sub_category_id.filter(val => {return val == data.jobroleCategoryId})
                                if(completedCheckForJobRole && completedCheckForJobRole.length) isCompletedJobRoleCourse = true
                            }
                            if (isCompletedJobRoleCourse || !data.jobroleCategoryId || data.jobroleCategoryId == 'all') {

                        // --------------- job role filter ----------------------------
                        if(iterator_2.course_division != 'stepenglish'){
                            completed_course_arr.push(iterator_2);
                        }
                        }
                            }
                        }
                    }
                }
                const key1 = "course_id";
                const array1 = [...new Map(completed_course_arr.map(item =>
                    [item[key1], item])).values()];
                comp_count = array1.length
            }
            else {
                comp_count = 0
            }
            let onGoingMatchArray = [
                { $expr: { $in: ["$course_id", "$$products"] } },
                 { "$expr": { "$eq": ["$is_published", true] } }, 
                 { "$expr": { "$eq": ["$is_active", true] } }
                ]

                if(data && data.jobroleCategoryId) onGoingMatchArray.push({"super_sub_category_id":data.jobroleCategoryId})

            var ongoing_postingdata = {
                database: 'course',
                model: 'batch_details',
                docType: 1,
                query: [
                    {
                        $match: {
                            "user_details.id": data.user_id, course_details:{ $elemMatch:{course_division: { $ne: "stepenglish"}}},
                            "isEnable" : false
                        }
                    },
                    { $addFields: { batchstart: { $dateToString: { format: "%Y-%m-%d", date: "$batchstartdate" } }, batchend: { $dateToString: { format: "%Y-%m-%d", date: "$batchenddate" } } } },
                    {
                        $lookup: {
                            from: "courses",
                            let: { products: "$course_details.id" },
                            pipeline: [
                                { $match: { $and: onGoingMatchArray} },
                            ],
                            as: "batch_course_details"
                        }
                    },
                    { $unwind: { "path": "$course_details", "preserveNullAndEmptyArrays": true } },
                    { $match: { "course_details.id": { $nin: match_course } } },
                    { $unwind: { "path": "$batch_course_details", "preserveNullAndEmptyArrays": true } },
                    { $match: { "batch_course_details.course_id": { $nin: match_course } } },
                    { $addFields: { "batch_course_id": "$batch_course_details.course_id" } },
                    {
                        $group: {
                            _id: "$_id",
                            "batch_course_details": {
                                $addToSet: {
                                    "_id": "$batch_course_details._id",
                                    "course_id": "$batch_course_details.course_id",
                                    "super_sub_category_id": "$batch_course_details.super_sub_category_id",
                                    "course_division": "$batch_course_details.course_division",
                                     //  added for job role filter
                                }
                            }
                        }
                    }
                ]
            };
            let responsedata = await invoke.makeHttpCall("post", "aggregateData", ongoing_postingdata);
            var ongoing_batch_details = responsedata.data;
            var ong_count;
            if (ongoing_batch_details.length > 0) {
                var ongoing_course_arr = [];
                for (const iterator_1 of ongoing_batch_details) {
                    for (const iterator_2 of iterator_1.batch_course_details) {
                        if (iterator_2.course_id != undefined) {
                            if (ongoing_course_arr.includes(iterator_2) == false) {
                                // --------------- job role filter ---------------------------- 
                                // let isOnGoingJobRoleCourse = true;
                                // if (data.jobroleCategoryId && jobRoleMappedData && jobRoleMappedData.length) {
                                //     var onGoingCheckForJobRole = _.find(jobRoleMappedData, { id: iterator_2.course_id, jobRoleId: data.jobroleCategoryId })
                                //     if (!onGoingCheckForJobRole) {
                                //         isOnGoingJobRoleCourse = false;
                                //     }
                                // }
                                // if (isOnGoingJobRoleCourse) {

                                    let isOnGoingJobRoleCourse = false;

                                    if(data.jobroleCategoryId && iterator_2.super_sub_category_id && iterator_2.super_sub_category_id.length) {
                                        let onGoingCheckForJobRole = iterator_2.super_sub_category_id.filter(val => {return val == data.jobroleCategoryId})
                                        if(onGoingCheckForJobRole && onGoingCheckForJobRole.length) isOnGoingJobRoleCourse = true
                                    }
                                    if (isOnGoingJobRoleCourse || !data.jobroleCategoryId || data.jobroleCategoryId == 'all') {
                              // --------------- job role filter ----------------------------                                
                                if(iterator_2.course_division != 'stepenglish'){
                                    ongoing_course_arr.push(iterator_2);
                                }
                        }
                            }
                        }
                    }
                }
                const key2 = "course_id";
                const ongoing_arr = [...new Map(ongoing_course_arr.map(item =>
                    [item[key2], item])).values()];
                ong_count = ongoing_arr.length
            }
            else {
                ong_count = 0
            }
                    var enroll_ongoing_courses = [];
                    var enroll_completed_courses = [];
                    var enroll_all_courses = [];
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
                    let enrol_responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
                    if (enrol_responsedata.data.length > 0) {
                        if (enrol_responsedata.data[0].course_id.length > 0) {
                            var playerstatus = {
                                database: 'user',
                                model: 'player_module_dtl',
                                docType: 0,
                                query: { "user_id": data.user_id}
                            }
                            let playerdata = await invoke.makeHttpCall("post", "readData", playerstatus);
                            if(playerdata.data != undefined){
                                for (const iterator of enrol_responsedata.data[0].enrolled_course_details) {
                                    var check_enrolled_count;
                                     check_enrolled_count = _.find(playerdata.data, {course_id : iterator.course_id});
                                    if(check_enrolled_count == undefined){
                                        check_enrolled_count = iterator;
                                    } 
                                    if(check_enrolled_count != undefined){
                                        if(check_enrolled_count.status == "completed"){
                                            enroll_completed_courses.push(iterator);
                                        }else{
                                            enroll_ongoing_courses.push(iterator);
                                        }
                                        enroll_all_courses.push(iterator);
                                    }
                                }
                            }
                        }
                    }
            var tmep_json = {
                ongoing_count: ong_count+enroll_ongoing_courses.length,
                completed_count: comp_count+enroll_completed_courses.length,
                all_count: all_count+enroll_all_courses.length
            }
            return   tmep_json;
    } catch (error) {
        console.log(error)
        return error
    }
};

let all_batchlearnerdashboard = async (data) => {
    try {
        let matchArray = [
            { $expr: { $in: ["$course_id", "$$products"] } },
            { "$expr": { "$eq": ["$is_published", true] } },
            { "$expr": { "$eq": ["$is_active", true] } }
           ];

           let jobRoleMappedData = [];
           if(data.jobroleCategoryId!='all' && data.jobroleCategoryId!=undefined) {
               let jobroleDataForCourse = await getJobRoleDataForCourse(data) // ----- for job role filter course
               if (jobroleDataForCourse && jobroleDataForCourse.success && jobroleDataForCourse.data && jobroleDataForCourse.data.length) {
                   jobroleDataForCourse.data.map(function (myObj) {
                       jobRoleMappedData.push(...myObj.course_details)
                   });
               }
               matchArray.push({"super_sub_category_id":data.jobroleCategoryId})
           }
        var all_postingdata = {
            database: 'course',
            model: 'batch_details',
            docType: 1,
            query: [
                {
                    $match: {
                        "user_details.id": data.user_id , 
                        "isEnable" : false
                    }
                },
                { $addFields: { batchstart: { $dateToString: { format: "%Y-%m-%d", date: "$batchstartdate" } }, batchend: { $dateToString: { format: "%Y-%m-%d", date: "$batchenddate" } } } },
                {
                    $lookup: {
                        from: "courses",
                        let: { products: "$course_details.id" },
                        pipeline: [
                            { $match: { $and: matchArray } },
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
                { "$addFields":{
                    "batch_course_details":{
                        "$filter":{
                            "input": "$batch_course_details",
                            "as": "batch_course_detail",
                            "cond": { "$ne":["$$batch_course_detail.course_division","stepenglish"]}
                        }
                    }
                } },
                { $addFields: { "batch_course_id": "$batch_course_details.course_id","course_division": "$batch_course_details.course_division" } },
                { $addFields: { "isTesting": "$batch_course_details.isTesting"} },
                { $addFields: {"sequence_course_details":"$course_details"}},
                { $addFields: {"batchwise_sequence_config":"$batchwise_sequence_config"}},
                {
                    $project: {
                        batch_id: "$batchid", "batch_course_details": "$batch_course_details", "activity_info": "$activity_course_details",
                        "all_course_id": "$batch_course_id", batch_start_date: "$batchstartdate", batchenddate: "$batchenddate", instructor_details: "$instructur_details", batch_name: "$batchname", batch_description: "$batchdescription",
                        batchwise_sequence_config: "$batchwise_sequence_config","sequence_course_details":1
                    }
                }
            ]
        };
        var all_data = await invoke.makeHttpCall("post", "aggregateData", all_postingdata);
        var perform_data = all_data.data
        var batch_details = [];
        let supersubCategoryArray = [];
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
                { $addFields: { assignment_batch_details: "$user_assignment_details.files" } },
                { $addFields: { project_batch_details: "$user_assignment_details.projectActivity" } }
                ]
            }
            let playeranduseruploaddoc = await invoke.makeHttpCall("post", "aggregateData", useruploadeddocdata);
            
            for (const iterator of perform_data) {

                if (iterator.batch_course_details.length > 0) {
                    for (const secniterator of iterator.batch_course_details) {
                        var format_data = {
                            courseid: secniterator.course_id,
                            user_id: data.user_id
                        }

                        // --------------------------------------------
                        var coursePresent = _.find(iterator.activity_info, { "courseid": secniterator.course_id})
                        if(coursePresent){
                            let userProjectCount=0
                            // secniterator.total_mid_course_project_count = 0;
                            secniterator.assignment_total_count = 0;

                            for (const literator of coursePresent.moduledetails) {
                            var check_project_total_count = _.filter(literator.topicdetails, { "activitytype": "Project","courseid": secniterator.course_id})
                            if (check_project_total_count && check_project_total_count.length>0){
                                //6930-issue fix- for project incorrect count
                                for (const loopnew of check_project_total_count){
                                    let isexistlearner =  _.filter(loopnew.learners, { "id" : data.user_id })
                                    if (isexistlearner && isexistlearner.length){
                                        userProjectCount = userProjectCount + 1;
                                    }
                                }
                            }
                            var check_assignment_total_count = _.filter(literator.topicdetails, { "activitytype": "Assignment","courseid": secniterator.course_id})
                                // secniterator.total_mid_course_project_count = userProjectCount
                            if (secniterator.assignment_total_count != undefined) {
                                secniterator.assignment_total_count = secniterator.assignment_total_count + check_assignment_total_count.length
                            }
                            else {
                                secniterator.assignment_total_count = check_assignment_total_count.length
                            }
                        }
                        }
                        // ------------------------------------------- 

                        var check_instructor_lead_session_count = await getTopicAttendanceDetailsByUsername(format_data);
                        if (check_instructor_lead_session_count.data != undefined) {
                            secniterator.image_instructor_lead_session_time = JSON.stringify(check_instructor_lead_session_count.data.instructor_lead_hours)
                        }
                        else {
                            secniterator.image_instructor_lead_session_time = ""
                        }
                        var check_modules = _.find(wcadata.data, { courseid: secniterator.course_id })
                        if (check_modules != undefined) {
                            secniterator.total_module_count = check_modules.coursedetails.length
                            for (const topiciterator of check_modules.coursedetails) {
                                if (secniterator.total_topic_count == undefined) {
                                    secniterator.total_topic_count = topiciterator.moduledetails.length
                                }
                                else {
                                    secniterator.total_topic_count = secniterator.total_topic_count + topiciterator.moduledetails.length
                                }
                            }
                            secniterator.week_total_count = check_modules.coursedetails.length
                            // secniterator.image_self_paced_learning_time = ""
                            secniterator.total_duration = check_modules.coursetime;
                            // secniterator.credits = check_modules.credits ? check_modules.credits : 0;
                            secniterator.image_instructor_lead_session_time = check_modules.image_instructor_lead_session_time ? check_modules.image_instructor_lead_session_time : 0;
                            // // // secniterator.image_self_paced_learning_time = check_modules.image_self_paced_learning_time ? check_modules.image_self_paced_learning_time : 0;
                            // secniterator.internal_assesment = check_modules.internal_assesment ? check_modules.internal_assesment : 0;  
                            secniterator.internal_assesment_completed = check_modules.internal_assesment_completed ? check_modules.internal_assesment_completed : 0;  
                        }
                        else {
                            secniterator.total_module_count = 0
                            secniterator.total_topic_count = 0
                            secniterator.week_total_count = 0
                            // secniterator.credits = 0;
                            secniterator.image_instructor_lead_session_time = 0;
                            // secniterator.image_self_paced_learning_time = 0;
                            // secniterator.internal_assesment = 0;
                            secniterator.internal_assesment_completed = 0;

                        }
                        if (check_instructor_lead_session_count.success == true) {
                            // secniterator.instructor_lead_session_total_count = 0;
                            // secniterator.instructor_lead_session_total_count = check_instructor_lead_session_count.data.Activity.length;
                            var get_instructor_led = await get_instructor_led_data(format_data);
                            secniterator.instructor_lead_session_completed_count = get_instructor_led.length
                        }
                        else {
                            // secniterator.instructor_lead_session_total_count = 0;
                            secniterator.instructor_lead_session_completed_count = 0;
                        }
                        if (playeranduseruploaddoc.data.length > 0) {
                            var get_project_submitted_count  =_.filter(playeranduseruploaddoc.data[0].project_batch_details[0], function(o) { return o.course_id == secniterator.course_id &&  o.submit_status != "notsubmitted"});
                            if (get_project_submitted_count && get_project_submitted_count.length) {
                                        secniterator.completed_mid_course_project_count = get_project_submitted_count.length
                            }else {
                                secniterator.completed_mid_course_project_count = 0
                            }
                            var get_self_paced_learning_progression = _.find(playeranduseruploaddoc.data, { course_id: secniterator.course_id });
                            if (get_self_paced_learning_progression != undefined) {
                                secniterator.course_status = get_self_paced_learning_progression.status
                                secniterator.self_paced_learning_progression = get_self_paced_learning_progression.course_percentage
                                secniterator.progress_class = progressCircleClass(secniterator.self_paced_learning_progression)
                                secniterator.lastLogIndex = get_self_paced_learning_progression.lastLogIndex
                                secniterator.toc = get_self_paced_learning_progression.toc==undefined?check_modules.toc:get_self_paced_learning_progression.toc
                                if(get_self_paced_learning_progression&&get_self_paced_learning_progression.status&&(get_self_paced_learning_progression.status=='completed')){
                                    secniterator.resume_topic =check_modules.coursedetails[0].moduledetails[0].link
                                }else{
                                    secniterator.resume_topic = get_self_paced_learning_progression.resume_topic==undefined?check_modules.coursedetails[0].moduledetails[0].link:get_self_paced_learning_progression.resume_topic
                                }
                                
                                secniterator.lastTopic = get_self_paced_learning_progression.lastTopic==undefined?check_modules.coursedetails[0].moduledetails[0].topicname:get_self_paced_learning_progression.lastTopic
                                secniterator.lastModule = get_self_paced_learning_progression.lastModule==undefined?check_modules.coursedetails[0].modulename:get_self_paced_learning_progression.lastModule
                                secniterator.checklevel = get_self_paced_learning_progression.checklevel
                                secniterator.module_id = get_self_paced_learning_progression.module_id==undefined?check_modules.coursedetails[0].id.toString():get_self_paced_learning_progression.module_id
                                secniterator.topic_id = get_self_paced_learning_progression.topic_id==undefined?check_modules.coursedetails[0].moduledetails[0].id.toString():get_self_paced_learning_progression.topic_id
                                var passed_module_count = _.filter(get_self_paced_learning_progression.module, { "status": "Passed" });
                                secniterator.week_completed_count = passed_module_count.length
                                secniterator.completed_module_count = passed_module_count.length
                                secniterator.current_week_count = iterator.batch_start_date ? getcurrentWeek(iterator.batch_start_date,iterator.batchenddate,true) :0
                                secniterator.actual_total_week = iterator.batch_start_date ? getcurrentWeek(iterator.batch_start_date,iterator.batchenddate,false) :0
                                secniterator.course_week_Percent = weekProgressValue({current_week_count:secniterator.current_week_count,current_week_count:secniterator.current_week_count})
                                var count = 0;
                                for (const topiterator of get_self_paced_learning_progression.module) {
                                    var check_topic_count = _.filter(topiterator.topic, { "status": "Passed" })
                                    count = count + check_topic_count.length
                                }
                                secniterator.completed_topic_count = count
                            }
                            else {
                                secniterator.self_paced_learning_progression = "0"
                                secniterator.progress_class = progressCircleClass(secniterator.self_paced_learning_progression)
                                secniterator.completed_module_count = 0
                            }
                            var findassignment;
                                if (playeranduseruploaddoc.data[0].user_assignment_details.length != 0) {
                                    findassignment  =_.filter(playeranduseruploaddoc.data[0].user_assignment_details[0].files, function(o) { return o.course_id == secniterator.course_id &&  o.submit_status != "notsubmitted"});
                                    if (findassignment && findassignment.length) {
                                    secniterator.assignment_submitted_count = findassignment.length
                                    }else {
                                    secniterator.assignment_submitted_count = 0
                                    }
                                }else {
                                    secniterator.assignment_submitted_count = 0
                                }
                                var get_course_percentage = _.find(playeranduseruploaddoc.data, {course_id : secniterator.course_id})
                                if(get_course_percentage != undefined){
                                    var checklevel=false;
                                    if(check_modules.coursedetails[0].module){
                                        checklevel=true
                                    }else{
                                        checklevel=false
                                    }
                                    secniterator.course_percentage = get_course_percentage.course_percentage
                                    secniterator.lastLogIndex = get_course_percentage.lastLogIndex
                                    secniterator.toc = get_course_percentage.toc==undefined?check_modules.toc:get_course_percentage.toc
                                    secniterator.resume_topic = get_course_percentage.resume_topic==undefined?check_modules.coursedetails[0].moduledetails[0].link:get_course_percentage.resume_topic
                                    secniterator.lastModule = get_course_percentage.lastModule==undefined?check_modules.coursedetails[0].modulename:get_course_percentage.lastModule
                                    secniterator.lastTopic = get_course_percentage.lastTopic==undefined?check_modules.coursedetails[0].moduledetails[0].topicname:get_course_percentage.lastTopic
                                    secniterator.checklevel =checklevel //get_course_percentage.checklevel
                                    secniterator.module_id = get_course_percentage.module_id==undefined?check_modules.coursedetails[0].id.toString():get_course_percentage.module_id
                                    secniterator.topic_id = get_course_percentage.topic_id==undefined?check_modules.coursedetails[0].moduledetails[0].id.toString():get_course_percentage.topic_id
                                }
                                else{
                                    secniterator.course_percentage = "0"
                                    secniterator.lastLogIndex = "0"
                                    secniterator.toc = check_modules.toc,
                                    secniterator.resume_topic = check_modules.coursedetails[0].moduledetails[0].link
                                    secniterator.lastTopic = check_modules.coursedetails[0].moduledetails[0].topicname
                                    secniterator.lastModule = check_modules.coursedetails[0].modulename
                                    secniterator.checklevel = checklevel
                                    secniterator.module_id = check_modules.coursedetails[0].moduledetails[0].parent.toString()
                                    secniterator.topic_id = check_modules.coursedetails[0].moduledetails[0].id.toString()
                                    
                                }
                        }
                        else {
                            secniterator.completed_mid_course_project_count = 0
                            secniterator.self_paced_learning_progression = "0"
                            secniterator.progress_class = progressCircleClass(secniterator.self_paced_learning_progression)
                            secniterator.completed_module_count = 0
                            secniterator.assignment_submitted_count = 0
                        }
                        var forumdata = {
                            database: 'user',
                            model: 'comment_status',
                            docType: 1,
                            query: [{ $match: { "course_details.course_id": secniterator.course_id, "batch_details.batch_id": iterator.batch_id } }, { $addFields: { courseid: "$course_details.course_id" } }]
                        }
                        let discussiondata = await invoke.makeHttpCall("post", "aggregateData", forumdata);
                        if (discussiondata.data.length > 0) {
                            var check = _.filter(discussiondata.data, { "courseid": secniterator.course_id });
                            if (check.length > 0) {
                                var check_active_thread_length = _.filter(check, { is_active: true })
                                secniterator.thread_count = 0
                                for (const secoiterator of check_active_thread_length) {
                                    if (secoiterator.batch_details && secoiterator.batch_details.batch_id != undefined) {
                                        if (all_batch_id.includes(secoiterator.batch_details.batch_id) == true) {
                                            secniterator.thread_count = secniterator.thread_count + 1
                                            for (const thirditerator of secoiterator.comment_details) {
                                                if (thirditerator.nodebb_response != undefined) {
                                                    if (thirditerator.nodebb_response.toPid != 0) {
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
                        }
                        else {
                            secniterator.thread_count = 0
                            secniterator.reply_count = 0
                            secniterator.comment_count = 0
                        }

                        // --------------- job role filter ---------------------------- 
                        // let isJobRoleCourse = true;
                        // if (data.jobroleCategoryId != 'all' && data.jobroleCategoryId != undefined &&
                        //     jobRoleMappedData && jobRoleMappedData.length) {
                        //     var checkForJobRole = _.find(jobRoleMappedData, { id: secniterator.course_id, jobRoleId: data.jobroleCategoryId })
                        //     if (!checkForJobRole) {
                        //         isJobRoleCourse = false;
                        //     }
                        // }
                        // if (isJobRoleCourse) {
                            let isJobRoleCourse = false;
                            if(data.jobroleCategoryId && secniterator.super_sub_category_id && secniterator.super_sub_category_id.length) {
                                let isCoursePresentForJobRole = secniterator.super_sub_category_id.filter(val => {return val == data.jobroleCategoryId})
                                if(isCoursePresentForJobRole && isCoursePresentForJobRole.length) isJobRoleCourse = true
                            }
                            if (isJobRoleCourse || !data.jobroleCategoryId || data.jobroleCategoryId == 'all') {
                        // --------------- job role filter ----------------------------
                        //batchwise Sequence implementation
                        console.log("iterator.batchwise_sequence",iterator.batchwise_sequence_config)
                        if(iterator.batchwise_sequence_config){
                            // allign_json.batchwise_sequence = secniterator.batchwise_sequence
                            let findbatchCourse = _.find(iterator.sequence_course_details,{id:secniterator.course_id})
                            if(findbatchCourse!=undefined){
                                secniterator.batchwise_sequence = findbatchCourse.batchwise_sequence
                            }
                        }
                        //
                        var allign_json = await form_data(secniterator)
                        allign_json.batchid = iterator.batch_id
                        allign_json.batch_name = iterator.batch_name
                        allign_json.batch_start_date = iterator.batch_start_date
                        allign_json.batch_end_date = iterator.batchenddate
                        allign_json.batchwise_sequence_config = iterator.batchwise_sequence_config
                        if (secniterator && secniterator.super_sub_category_id &&  
                            secniterator.super_sub_category_id.length && data.jobroleCategoryId=='all' && data.jobroleCategoryId!=undefined){
                            secniterator.super_sub_category_id.forEach(superElement =>{
                                supersubCategoryArray.push(superElement)
                            })
                        }
                        batch_details.push(allign_json);
                    }
                    }
                }
            }
        }
        const key = "course_id";
        const courseArray = [...new Map(batch_details.map(item =>
            [item[key], item])).values()];
        //////////// sequence new flow - based on category level3 - ALL TAB
        if (data.jobroleCategoryId!='all' && data.jobroleCategoryId!=undefined){
            supersubCategoryArray = [];
            supersubCategoryArray.push(data.jobroleCategoryId)
        }
        //batchwise Sequence implementation
        let batchwiseSeq = false;
        if (data.jobroleCategoryId=='all'){
            var find_batchwiseSeq = _.find(courseArray, { batchwise_sequence_config: true });
            console.log("find_batchwiseSeq",find_batchwiseSeq)
            if (find_batchwiseSeq != undefined) {
                supersubCategoryArray = [];
                batchwiseSeq = true;
            }
        }
        //
        if (courseArray.length && supersubCategoryArray.length){
            supersubCategoryArray = _.uniq(supersubCategoryArray)
            var sequenceData = {
                database: 'course',
                model: 'course_super_sub_category',
                docType: 1,
                query: [{ $match: { "super_sub_category_id": { $in: supersubCategoryArray } , "sequence.course_id" : {$exists:true} } },
                    {$addFields: {"sequence.createdOn" : "$created_on"}},
                    { $project: { "created_on": 1, "sequence": 1 } },
                    {$sort : { "created_on": 1}}
                ]
            }
            let level3CategoryResponse = await invoke.makeHttpCall("post", "aggregateData", sequenceData);
            if (level3CategoryResponse && level3CategoryResponse.data.length) {
                let categoryData = _.map(level3CategoryResponse.data, 'sequence');
                categoryData.forEach(categElement => {
                    categElement.forEach(seqElement => {
                        let objIndex = courseArray.findIndex((obj => obj.course_id == seqElement.course_id)); 
                        if (objIndex!=-1){
                            if (!courseArray[objIndex].categoryCreatedOn){
                                courseArray[objIndex].categoryCreatedOn = seqElement.createdOn
                                courseArray[objIndex].order = seqElement.order
                            }
                        }
                    })
                })
                let sortArray1 = _.orderBy(courseArray, ['categoryCreatedOn','order'], ['asc']);
                return sortArray1
            }else{
                //normal flow
                let sortArray2 = _.orderBy(courseArray, ['order'], ['asc']);
                return sortArray2
            }
        // sequence code end    
        }else{
            //batchwise Sequence implementation
            if(batchwiseSeq){
                let sortArray4 = _.orderBy(courseArray, ['batchwise_sequence'], ['asc']);
                return sortArray4
            }else{
                //normal flow(first level)
                let sortArray3 = _.orderBy(courseArray, ['order'], ['asc']);
                return sortArray3
            }
        }
    } catch (error) {
        console.log(error)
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
            { $match: { "result.moduledetails.topicdetails.courseid": params.courseid, "result.moduledetails.topicdetails.activitytype": "Live Classroom", "result.moduledetails.topicdetails.status": "true" } },
            {
                $addFields: {
                    "Status": {
                        "$cond": {
                            "if": { "$gt": ["$result.moduledetails.topicdetails.startdate", date] },
                            "then": "Up Coming",
                            "else": {
                                "$cond": {
                                    "if": { "$lt": ["$result.moduledetails.topicdetails.enddate", date] },
                                    "then": "Completed",
                                    "else": "On going"
                                }
                            }
                        }
                    }
                }
            },
            {
                $project: {
                    activity_details: "$result.moduledetails.topicdetails", "status": "$Status"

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

            {
                $match: {
                    "result.moduledetails.topicdetails.courseid": params.courseid,
                    "result.moduledetails.topicdetails.activitytype": "Live Classroom",
                    "result.moduledetails.topicdetails.status": "true"
                }
            },
            {
                $project: {
                    activity_details: "$result.moduledetails.topicdetails", "status": "$Status"

                }
            }
            ]
        };
        const result = await invoke.makeHttpCall('post', 'aggregateData', postdata1);
        const finalResponse = {
            'Activity': responsedata.data
        };
        if (result.data.length > 0) {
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
            return { success: true, message: 'Found Data!', data: finalResponse };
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
            query: [{ $match: { "user_details.id": data.user_id } },
            {
                $lookup: {
                    from: "activity_details",
                    localField: "batchid",
                    foreignField: "batchid",
                    as: "result"
                }
            },
            { $unwind: { "path": "$result", "preserveNullAndEmptyArrays": true } },
            { $unwind: { "path": "$result.moduledetails", "preserveNullAndEmptyArrays": true } },
            { $unwind: { "path": "$result.moduledetails.topicdetails", "preserveNullAndEmptyArrays": true } },
            { $match: { "result.moduledetails.topicdetails.courseid": data.courseid , "result.moduledetails.topicdetails.activitytype": "Live Classroom" , "result.moduledetails.topicdetails.status": "true"} },
            { $unwind: { "path": "$result.moduledetails.topicdetails.attendencedetails", "preserveNullAndEmptyArrays": true } },
            { $match: { "result.moduledetails.topicdetails.attendencedetails.UserId": data.user_id } },
            {
                "$addFields": {
                    "user_status":
                    {
                        $switch: {
                            branches: [
                                { case: { $eq: ['$result.moduledetails.topicdetails.attendencedetails.Attendence', 'yes'] }, then: 'Present' },
                                { case: { $eq: ['$result.moduledetails.topicdetails.attendencedetails.Attendence', 'Yes'] }, then: 'Present' },
                                { case: { $eq: ['$result.moduledetails.topicdetails.attendencedetails.Attendence', 'YEs'] }, then: 'Present' },
                                { case: { $eq: ['$result.moduledetails.topicdetails.attendencedetails.Attendence', 'YES'] }, then: 'Present' },
                                { case: { $eq: ['$result.moduledetails.topicdetails.attendencedetails.Attendence', 'yeS'] }, then: 'Present' },
                                { case: { $eq: ['$result.moduledetails.topicdetails.attendencedetails.Attendence', 'yES'] }, then: 'Present' },
                                { case: { $eq: ['$result.moduledetails.topicdetails.attendencedetails.Attendence', 'y'] }, then: 'Present' },
                                { case: { $eq: ['$result.moduledetails.topicdetails.attendencedetails.Attendence', 'Y'] }, then: 'Present' }],
                            default: "Absent"
                        }
                    }
                }
            },
            { $match: { "user_status": "Present" } },
            { $project: { "_id": 1, "attendencedetails": "$result.moduledetails.topicdetails.attendencedetails", "user_status": "$user_status" } }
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

let form_data = async (data) => {
    try { 
     var  format_json = {
            isTesting:data.isTesting ? data.isTesting : false,
            course_type: data.course_type,
            categoryName: data.course_category,
            course_img_url: data.course_img_url,
            order:data.order, 
            isBatchCourse: true,
            // image_instructor_lead_session_time: "7", 
            image_instructor_lead_session_time: data.image_instructor_lead_session_time,
            // // image_self_paced_learning_time: data.image_self_paced_learning_time,
            // // // total_mid_course_project_count:data.total_mid_course_project_count ? data.total_mid_course_project_count : 0,
            // internal_assesment: data.internal_assesment,
            internal_assesment_completed : data.internal_assesment_completed,
            final_assesment: '',
            course_name: data.course_name,
            course_description: data.course_description, 
            course_long_description: data.course_long_description,
            short_description: data.short_description,
            author_name: data.author_details[0].author_name ? data.author_details[0].author_name : "",
            total_duration: data.total_duration,
            credits: data.credits,
            instructor_lead_session_completed_count: data.instructor_lead_session_completed_count ? data.instructor_lead_session_completed_count : 0,
            // // // instructor_lead_session_total_count: data.instructor_lead_session_total_count ? data.instructor_lead_session_total_count : 0,
            completed_mid_course_project_count: data.completed_mid_course_project_count ? data.completed_mid_course_project_count : 0,
            week_completed_count: data.week_completed_count ? data.week_completed_count : 0,
            current_week_count:data.current_week_count ? data.current_week_count : 0,
            actual_total_week:data.actual_total_week ? data.actual_total_week : 0,
            week_total_count: data.week_total_count ? data.week_total_count : 0,
            Self_Paced_Learning_CARD: '',
            self_paced_learning_progression: data.self_paced_learning_progression,
            progress_class: data.progress_class,
            course_week_Percent:data.course_week_Percent,
            completed_module_count: data.completed_module_count ? data.completed_module_count : 0,
            total_module_count: data.total_module_count ? data.total_module_count : 0,
            completed_topic_count: data.completed_topic_count ? data.completed_topic_count : 0,
            total_topic_count: data.total_topic_count ? data.total_topic_count : 0,
            course_status: data.course_status,
            thread_count: data.thread_count ? data.thread_count : 0,
            comment_count: data.comment_count ? data.comment_count : 0,
            reply_count: data.reply_count ? data.reply_count : 0,
            assignment_submitted_count: data.assignment_submitted_count ? data.assignment_submitted_count : 0,
            assignment_total_count: data.assignment_total_count ? data.assignment_total_count : 0,
            course_id: data.course_id,
            course_percentage: data.course_percentage,
            lastLogIndex: data.lastLogIndex,
            toc:data.toc,
            link:data.resume_topic,
            lastModule:data.lastModule,
            lastTopic:data.lastTopic,
            checklevel:data.checklevel,
            module_id:data.module_id,
            topic_id:data.topic_id,
            wishlisted: "",
            wishlist_id: "",
            feed_back: data.feed_back,
            credits: data.courseMetaData ? data.courseMetaData.credits : "",
            instructor_lead_session_total_count: data.courseMetaData ? data.courseMetaData.live_interactions : 0,
            internal_assesment: data.courseMetaData ? data.courseMetaData.internal_assesments : 0,
            image_self_paced_learning_time: data.courseMetaData ? data.courseMetaData.self_learning_duration : 0,
            total_mid_course_project_count:data.courseMetaData ? data.courseMetaData.course_projects : 0,
            courseBy:data.courseMetaData ? data.courseMetaData.course_by: "",
            enableCredits : data.courseMetaData ? data.courseMetaData.enable_credits : false,
            selflearning_totalweeks : data.courseMetaData ? data.courseMetaData.selflearning_totalweeks : "",
            QA_totalweeks : data.courseMetaData ? data.courseMetaData.QA_totalweeks : "",
            batchwise_sequence : data.batchwise_sequence ? data.batchwise_sequence : "",
        };
        return format_json;
    } catch (error) {
        return error;
    }
}

let completed_batchlearnerdashboard = async (data) => {
    try {
        var check_data = {
            database: 'user',
            model: 'player_module_dtl',
            docType: 1,
            query: [
                { $match: { "user_id": data.user_id, "status": "completed" } },
                // { $unwind: { "path": "$course_dtl", "preserveNullAndEmptyArrays": true } },
                // { $match: { "user_id": data.user_id, "course_dtl.status": "completed" } },
                { $group: { _id: "null", "course_id": { "$addToSet": "$course_id" } } },
                { $project: { "course_id": "$course_id", "_id": 0 } }
            ]
        };
        var get_player_course = await invoke.makeHttpCall("post", "aggregateData", check_data);
        var match_course;
        if (get_player_course.data[0]) {
            if (get_player_course.data[0].course_id != undefined) {
                match_course = get_player_course.data[0].course_id;
            } else {
                match_course = [''];
            }
        } else {
            match_course = [''];
        }
        let matchArray = [{ $expr: { $in: ["$course_id", match_course] } }, 
        { "$expr": { "$eq": ["$is_published", true] } }, 
        { "$expr": { "$eq": ["$is_active", true] } }]

        let jobRoleMappedData = [];
        if (data.jobroleCategoryId != 'all' && data.jobroleCategoryId != undefined) {
            let jobroleDataForCourse = await getJobRoleDataForCourse(data) // ----- for job role filter course
            if (jobroleDataForCourse && jobroleDataForCourse.success && jobroleDataForCourse.data && jobroleDataForCourse.data.length) {
                jobroleDataForCourse.data.map(function (myObj) {
                    jobRoleMappedData.push(...myObj.course_details)
                });
            }
            matchArray.push({ "super_sub_category_id": data.jobroleCategoryId })
        }
        var completed_postingdata = {
            database: 'course',
            model: 'batch_details',
            docType: 1,
            query: [
                {
                    $match: {
                        "user_details.id": data.user_id ,
                        "isEnable" : false
                    }
                },
                { $addFields: { batchstart: { $dateToString: { format: "%Y-%m-%d", date: "$batchstartdate" } }, batchend: { $dateToString: { format: "%Y-%m-%d", date: "$batchenddate" } } } },
                {
                    $lookup: {
                        from: "courses",
                        let: { products: "$course_details.id" },
                        pipeline: [
                            { $match: { $and: matchArray } }
                        ],
                        as: "batch_course_details"
                    }
                },
                { $addFields: {"sequence_course_details":"$course_details"}},
                { $addFields : {"batchwise_sequence_config" : "$batchwise_sequence_config"}},
                { $unwind: { "path": "$course_details", "preserveNullAndEmptyArrays": true } },
                { $match: { "course_details.id": { $in: match_course } } },
                {
                    $lookup: {
                        from: "activity_details",
                        localField: "batchid",
                        foreignField: "batchid",
                        as: "activity_course_details"
                    }
                },
                { $sort: { batchstartdate: -1 } },
                { "$addFields":{
                    "batch_course_details":{
                        "$filter":{
                            "input": "$batch_course_details",
                            "as": "batch_course_detail",
                            "cond": { "$ne":["$$batch_course_detail.course_division","stepenglish"]}
                        }
                    }
                } },
                { $addFields: { "batch_course_id": "$batch_course_details.course_id" } },
                { $addFields: { "isTesting": "$batch_course_details.isTesting" } },
                {
                    $project: {
                        batch_id: "$batchid", "batch_course_details": "$batch_course_details", "activity_info": "$activity_course_details",
                        "all_course_id": "$batch_course_id", batch_start_date: "$batchstartdate", batchenddate: "$batchenddate", instructor_details: "$instructur_details", batch_name: "$batchname", batch_description: "$batchdescription",
                        batchwise_sequence_config: "$batchwise_sequence_config","sequence_course_details":1
                    }
                }
            ]
        };
        var completed_data = await invoke.makeHttpCall("post", "aggregateData", completed_postingdata);
        var perform_data = completed_data.data;
        var batch_details = [];
        let supersubCategoryArray = [];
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
                { $addFields: { assignment_batch_details: "$user_assignment_details.files" } },
                { $addFields: { project_batch_details: "$user_assignment_details.projectActivity" } }
                ]
            }
            let playeranduseruploaddoc = await invoke.makeHttpCall("post", "aggregateData", useruploadeddocdata);
            for (const iterator of perform_data) {
                // for (const seciterator of iterator.activity_info) {
                //     for (const literator of seciterator.moduledetails) {
                //         if (iterator.batch_course_details.length > 0) {
                //             for (const matchiterator of iterator.batch_course_details) {
                //                 let userProjectCount=0
                //                 var check_project_total_count = _.filter(literator.topicdetails, { "activitytype": "Project","courseid": matchiterator.course_id})
                //                 if (check_project_total_count && check_project_total_count.length>0){
                //                     //6930-issue fix- for project incorrect count
                //                     for (const loopnew of check_project_total_count){
                //                         let isexistlearner =  _.filter(loopnew.learners, { "id" : data.user_id })
                //                         if (isexistlearner && isexistlearner.length>0){
                //                             userProjectCount = check_project_total_count.length
                //                         }
                //                     }
                //                 }
                //                 var check_assignment_total_count = _.filter(literator.topicdetails, { "activitytype": "Assignment","courseid": matchiterator.course_id})
                                // if (matchiterator.total_mid_course_project_count != undefined) {
                                //     matchiterator.total_mid_course_project_count = matchiterator.total_mid_course_project_count + userProjectCount
                //                 }
                //                 else {
                                    // matchiterator.total_mid_course_project_count = userProjectCount
                //                 }
                //                 if (matchiterator.assignment_total_count != undefined) {
                //                     matchiterator.assignment_total_count = matchiterator.assignment_total_count + check_assignment_total_count.length
                //                 }
                //                 else {
                //                     matchiterator.assignment_total_count = check_assignment_total_count.length
                //                 }
                //             }
                //         }
                //     }
                // }
                if (iterator.batch_course_details.length > 0) {
                    for (const secniterator of iterator.batch_course_details) {
                        var format_data = {
                            courseid: secniterator.course_id,
                            user_id: data.user_id
                        }
                                                                        // --------------------------------------------
                                                                        var coursePresent = _.find(iterator.activity_info, { "courseid": secniterator.course_id})
                                                                        if(coursePresent){
                                                                            let userProjectCount=0
                                                                            // secniterator.total_mid_course_project_count = 0;
                                                                            secniterator.assignment_total_count = 0;
                                                
                                                                            for (const literator of coursePresent.moduledetails) {
                                                                            var check_project_total_count = _.filter(literator.topicdetails, { "activitytype": "Project","courseid": secniterator.course_id})
                                                                            if (check_project_total_count && check_project_total_count.length>0){
                                                                                for (const loopnew of check_project_total_count){
                                                                                    let isexistlearner =  _.filter(loopnew.learners, { "id" : data.user_id })
                                                                                    if (isexistlearner && isexistlearner.length){
                                                                                        userProjectCount = userProjectCount + 1;
                                                                                    }
                                                                                }
                                                                            }
                                                                            var check_assignment_total_count = _.filter(literator.topicdetails, { "activitytype": "Assignment","courseid": secniterator.course_id})
                                                                                // secniterator.total_mid_course_project_count = userProjectCount
                                                                            if (secniterator.assignment_total_count != undefined) {
                                                                                secniterator.assignment_total_count = secniterator.assignment_total_count + check_assignment_total_count.length
                                                                            }
                                                                            else {
                                                                                secniterator.assignment_total_count = check_assignment_total_count.length
                                                                            }
                                                                        }
                                                                        }
                                                                        // ------------------------------------------- 
                        var check_instructor_lead_session_count = await getTopicAttendanceDetailsByUsername(format_data);
                        if (check_instructor_lead_session_count.data != undefined) {
                            secniterator.image_instructor_lead_session_time = JSON.stringify(check_instructor_lead_session_count.data.instructor_lead_hours)
                        }
                        else {
                            secniterator.image_instructor_lead_session_time = ""
                        }
                        var check_modules = _.find(wcadata.data, { courseid: secniterator.course_id })
                        if (check_modules != undefined) {
                            secniterator.total_module_count = check_modules.coursedetails.length
                            for (const topiciterator of check_modules.coursedetails) {
                                if (secniterator.total_topic_count == undefined) {
                                    secniterator.total_topic_count = topiciterator.moduledetails.length
                                }
                                else {
                                    secniterator.total_topic_count = secniterator.total_topic_count + topiciterator.moduledetails.length
                                }
                            }
                            secniterator.week_total_count = check_modules.coursedetails.length
                            // secniterator.image_self_paced_learning_time = ""
                            secniterator.total_duration = check_modules.coursetime;
                            // secniterator.credits = check_modules.credits ? check_modules.credits : 0;
                            secniterator.image_instructor_lead_session_time = check_modules.image_instructor_lead_session_time ? check_modules.image_instructor_lead_session_time : 0;
                            // // // secniterator.image_self_paced_learning_time = check_modules.image_self_paced_learning_time ? check_modules.image_self_paced_learning_time : 0;
                            // secniterator.internal_assesment = check_modules.internal_assesment ? check_modules.internal_assesment : 0;  
                            secniterator.internal_assesment_completed = check_modules.internal_assesment_completed ? check_modules.internal_assesment_completed : 0;  

                        }
                        else {
                            secniterator.total_module_count = 0
                            secniterator.total_topic_count = 0
                            secniterator.week_total_count = 0
                            // secniterator.credits = 0;
                            secniterator.image_instructor_lead_session_time = 0;
                            // secniterator.image_self_paced_learning_time = 0;
                            // secniterator.internal_assesment = 0;
                            secniterator.internal_assesment_completed = 0;

                        }
                        if (check_instructor_lead_session_count.success == true) {
                            // secniterator.instructor_lead_session_total_count = 0;
                            // secniterator.instructor_lead_session_total_count = check_instructor_lead_session_count.data.Activity.length;
                            var get_instructor_led = await get_instructor_led_data(format_data);
                            secniterator.instructor_lead_session_completed_count = get_instructor_led.length
                        }
                        else {
                            // secniterator.instructor_lead_session_total_count = 0;
                            secniterator.instructor_lead_session_completed_count = 0;
                        }
                        if (playeranduseruploaddoc.data.length > 0) {
                            var get_project_submitted_count  =_.filter(playeranduseruploaddoc.data[0].project_batch_details[0], function(o) { return o.course_id == secniterator.course_id &&  o.submit_status != "notsubmitted"});
                            if (get_project_submitted_count && get_project_submitted_count.length) {
                                        secniterator.completed_mid_course_project_count = get_project_submitted_count.length
                            }else {
                                secniterator.completed_mid_course_project_count = 0
                            }
                            var get_self_paced_learning_progression = _.find(playeranduseruploaddoc.data, { course_id: secniterator.course_id });
                            if (get_self_paced_learning_progression != undefined) {
                                secniterator.course_status = get_self_paced_learning_progression.status
                                secniterator.self_paced_learning_progression = get_self_paced_learning_progression.course_percentage
                                secniterator.progress_class = progressCircleClass(secniterator.self_paced_learning_progression)
                                secniterator.lastLogIndex = get_self_paced_learning_progression.lastLogIndex
                                secniterator.toc = get_self_paced_learning_progression.toc==undefined?check_modules.toc: get_self_paced_learning_progression.toc
                                if(get_self_paced_learning_progression&&get_self_paced_learning_progression.status&&(get_self_paced_learning_progression.status=='completed')){
                                    secniterator.resume_topic = check_modules.coursedetails[0].moduledetails[0].link
                                }
                                else{
                                    secniterator.resume_topic = get_self_paced_learning_progression.resume_topic==undefined?check_modules.coursedetails[0].moduledetails[0].link:get_self_paced_learning_progression.resume_topic
                                }
                                secniterator.lastTopic = get_self_paced_learning_progression.lastTopic==undefined?check_modules.coursedetails[0].moduledetails[0].topicname:get_self_paced_learning_progression.lastTopic
                                secniterator.lastModule = get_self_paced_learning_progression.lastModule==undefined?check_modules.coursedetails[0].modulename:get_self_paced_learning_progression.lastModule
                                secniterator.checklevel = get_self_paced_learning_progression.checklevel
                                secniterator.module_id = get_self_paced_learning_progression.module_id==undefined?check_modules.coursedetails[0].id.toString(): get_self_paced_learning_progression.module_id
                                secniterator.topic_id = get_self_paced_learning_progression.topic_id==undefined?check_modules.coursedetails[0].moduledetails[0].id.toString():get_self_paced_learning_progression.topic_id
                                var passed_module_count = _.filter(get_self_paced_learning_progression.module, { "status": "Passed" });
                                secniterator.week_completed_count = passed_module_count.length
                                secniterator.completed_module_count = passed_module_count.length
                                secniterator.current_week_count = iterator.batch_start_date ? getcurrentWeek(iterator.batch_start_date,iterator.batchenddate,true) :0
                                secniterator.actual_total_week = iterator.batch_start_date ? getcurrentWeek(iterator.batch_start_date,iterator.batchenddate,false) :0
                                secniterator.course_week_Percent = weekProgressValue({current_week_count:secniterator.current_week_count,current_week_count:secniterator.current_week_count})

                                var count = 0;
                                for (const topiterator of get_self_paced_learning_progression.module) {
                                    var check_topic_count = _.filter(topiterator.topic, { "status": "Passed" })
                                    count = count + check_topic_count.length
                                }
                                secniterator.completed_topic_count = count
                            }
                            else {
                                secniterator.self_paced_learning_progression = "0"
                                secniterator.progress_class = progressCircleClass(secniterator.self_paced_learning_progression)
                                secniterator.completed_module_count = 0
                            }
                            var findassignment;
                                if (playeranduseruploaddoc.data[0].user_assignment_details.length != 0) {
                                    findassignment  =_.filter(playeranduseruploaddoc.data[0].user_assignment_details[0].files, function(o) { return o.course_id == secniterator.course_id &&  o.submit_status != "notsubmitted"});
                                    if (findassignment && findassignment.length) {
                                    secniterator.assignment_submitted_count = findassignment.length
                                    }else {
                                    secniterator.assignment_submitted_count = 0
                                    }
                                }else {
                                    secniterator.assignment_submitted_count = 0
                                }
                                var get_course_percentage = _.find(playeranduseruploaddoc.data, {course_id : secniterator.course_id})
                                if(get_course_percentage != undefined){
                                    if(check_modules.coursedetails[0].module){
                                        checklevel=true
                                    }else{
                                        checklevel=false
                                    }
                                    secniterator.course_percentage = get_course_percentage.course_percentage
                                    secniterator.lastLogIndex = get_course_percentage.lastLogIndex
                                    secniterator.toc = get_course_percentage.toc==undefined?check_modules.toc: get_course_percentage.toc
                                    if(get_self_paced_learning_progression&&get_self_paced_learning_progression.status&&(get_self_paced_learning_progression.status=='completed')){
                                        secniterator.resume_topic = check_modules.coursedetails[0].moduledetails[0].link
                                    }else{
                                        secniterator.resume_topic = get_course_percentage.resume_topic==undefined?check_modules.coursedetails[0].moduledetails[0].link:get_course_percentage.resume_topic
                                    }
                                    
                                    secniterator.lastTopic = get_course_percentage.lastTopic==undefined?check_modules.coursedetails[0].moduledetails[0].topicname:get_course_percentage.lastTopic
                                    secniterator.lastModule = get_course_percentage.lastModule==undefined?check_modules.coursedetails[0].modulename:get_course_percentage.lastModule
                                    secniterator.checklevel = checklevel//get_course_percentage.checklevel
                                    secniterator.module_id = get_course_percentage.module_id==undefined?check_modules.coursedetails[0].id:get_course_percentage.module_id
                                    secniterator.topic_id = get_course_percentage.topic_id==undefined?check_modules.coursedetails[0].moduledetails[0].id:get_course_percentage.topic_id
                                }
                                else{
                                    secniterator.course_percentage = "0"
                                    secniterator.lastLogIndex = "0"
                                    secniterator.toc = check_modules.toc
                                    secniterator.resume_topic = check_modules.coursedetails[0].moduledetails[0].link
                                    secniterator.lastTopic = check_modules.coursedetails[0].moduledetails[0].topicname
                                    secniterator.lastModule = check_modules.coursedetails[0].modulename
                                    secniterator.checklevel = checklevel
                                    secniterator.module_id = check_modules.coursedetails[0].moduledetails[0].parent.toString()
                                    secniterator.topic_id = check_modules.coursedetails[0].moduledetails[0].id.toString()
                                }
                        }
                        else {
                            secniterator.completed_mid_course_project_count = 0
                            secniterator.self_paced_learning_progression = "0"
                            secniterator.progress_class = progressCircleClass(secniterator.self_paced_learning_progression)
                            secniterator.completed_module_count = 0
                            secniterator.assignment_submitted_count = 0
                        }
                        var forumdata = {
                            database: 'user',
                            model: 'comment_status',
                            docType: 1,
                            query: [{ $match: { "course_details.course_id": secniterator.course_id, "batch_details.batch_id": iterator.batch_id } }, { $addFields: { courseid: "$course_details.course_id" } }]
                        }
                        let discussiondata = await invoke.makeHttpCall("post", "aggregateData", forumdata);
                        if (discussiondata.data.length > 0) {
                            var check = _.filter(discussiondata.data, { "courseid": secniterator.course_id });
                            if (check.length > 0) {
                                var check_active_thread_length = _.filter(check, { is_active: true })
                                secniterator.thread_count = 0
                                for (const secoiterator of check_active_thread_length) {
                                    if (secoiterator.batch_details && secoiterator.batch_details.batch_id != undefined) {
                                        if (all_batch_id.includes(secoiterator.batch_details.batch_id) == true) {
                                            secniterator.thread_count = secniterator.thread_count + 1
                                            for (const thirditerator of secoiterator.comment_details) {
                                                if (thirditerator.nodebb_response != undefined) {
                                                    if (thirditerator.nodebb_response.toPid != 0) {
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
                        }
                        else {
                            secniterator.thread_count = 0
                            secniterator.reply_count = 0
                            secniterator.comment_count = 0
                        }

                        // --------------- job role filter ---------------------------- 
                        // let isJobRoleCourse = true;
                        // if (data.jobroleCategoryId != 'all' && data.jobroleCategoryId != undefined &&
                        //     jobRoleMappedData && jobRoleMappedData.length) {
                        //     var checkForJobRole = _.find(jobRoleMappedData, { id: secniterator.course_id, jobRoleId: data.jobroleCategoryId })
                        //     if (!checkForJobRole) {
                        //         isJobRoleCourse = false;
                        //     }
                        // }
                        // if (isJobRoleCourse) {
                            let isJobRoleCourse = false;
                            if(data.jobroleCategoryId && secniterator.super_sub_category_id && secniterator.super_sub_category_id.length) {
                                let isCoursePresentForJobRole = secniterator.super_sub_category_id.filter(val => {return val == data.jobroleCategoryId})
                                if(isCoursePresentForJobRole && isCoursePresentForJobRole.length) isJobRoleCourse = true
                            }
                            if (isJobRoleCourse || !data.jobroleCategoryId || data.jobroleCategoryId == 'all') {
                        // --------------- job role filter ----------------------------
                        //batchwise Sequence implementation
                        console.log("iterator.batchwise_sequence",iterator.batchwise_sequence_config)
                        if(iterator.batchwise_sequence_config){
                            // allign_json.batchwise_sequence = secniterator.batchwise_sequence
                            let findbatchCourse = _.find(iterator.sequence_course_details,{id:secniterator.course_id})
                            if(findbatchCourse!=undefined){
                                secniterator.batchwise_sequence = findbatchCourse.batchwise_sequence
                            }
                        }
                        //
                        var allign_json = await form_data(secniterator)
                        allign_json.batchid = iterator.batch_id
                        allign_json.batch_name = iterator.batch_name
                        allign_json.batch_start_date= iterator.batch_start_date
                        allign_json.batch_end_date= iterator.batchenddate
                        allign_json.batchwise_sequence_config = iterator.batchwise_sequence_config
                        if (secniterator && secniterator.super_sub_category_id &&  
                            secniterator.super_sub_category_id.length && data.jobroleCategoryId=='all' && data.jobroleCategoryId!=undefined){
                            secniterator.super_sub_category_id.forEach(superElement =>{
                                supersubCategoryArray.push(superElement)
                            })
                        }
                        batch_details.push(allign_json);
                    }
                    }
                }
            }
        }
        const key = "course_id";
        const courseArray = [...new Map(batch_details.map(item =>
            [item[key], item])).values()];
        // sequence new flow - based on category level3  - COMPLETED TAB
        if (data.jobroleCategoryId!='all' && data.jobroleCategoryId!=undefined){
            supersubCategoryArray = [];
            supersubCategoryArray.push(data.jobroleCategoryId)
        }
        //batchwise Sequence implementation
        let batchwiseSeq = false;
        if (data.jobroleCategoryId=='all'){
            var find_batchwiseSeq = _.find(courseArray, { batchwise_sequence_config: true });
            console.log("find_batchwiseSeq",find_batchwiseSeq)
            if (find_batchwiseSeq != undefined) {
                supersubCategoryArray = [];
                batchwiseSeq = true;
            }
        }
        if (courseArray.length && supersubCategoryArray.length){
            supersubCategoryArray = _.uniq(supersubCategoryArray)
            var sequenceData = {
                database: 'course',
                model: 'course_super_sub_category',
                docType: 1,
                query: [{ $match: { "super_sub_category_id": { $in: supersubCategoryArray } , "sequence.course_id" : {$exists:true} } },
                    {$addFields: {"sequence.createdOn" : "$created_on"}},
                    { $project: { "created_on": 1, "sequence": 1 } },
                    {$sort : { "created_on": 1}}
                ]
            }
            let level3CategoryResponse = await invoke.makeHttpCall("post", "aggregateData", sequenceData);
            if (level3CategoryResponse && level3CategoryResponse.data.length) {
                let categoryData = _.map(level3CategoryResponse.data, 'sequence');
                categoryData.forEach(categElement => {
                    categElement.forEach(seqElement => {
                        let objIndex = courseArray.findIndex((obj => obj.course_id == seqElement.course_id)); 
                        if (objIndex!=-1){
                            if (!courseArray[objIndex].categoryCreatedOn){
                                courseArray[objIndex].categoryCreatedOn = seqElement.createdOn
                                courseArray[objIndex].order = seqElement.order
                            }
                        }
                    })
                })
                let sortArray1 = _.orderBy(courseArray, ['categoryCreatedOn','order'], ['asc']);
                return sortArray1
            }else{
                //normal flow
                let sortArray2 = _.orderBy(courseArray, ['order'], ['asc']);
                return sortArray2
            }
        // sequence code end    
        }else{
            //batchwise Sequence implementation
            if(batchwiseSeq){
                let sortArray4 = _.orderBy(courseArray, ['batchwise_sequence'], ['asc']);
                return sortArray4
            }else{
                //normal flow(first level)
                let sortArray3 = _.orderBy(courseArray, ['order'], ['asc']);
                return sortArray3
            }
        }
    } catch (error) {
        return error
    }
};

let courseForusers = async (data,requestType) => {
    try {       
        let matchArray = [
            { $expr: { "$eq": ["$course_id", "$$products"] } }, 
            { "$expr": { "$eq": ["$is_published", true] } }, 
            { "$expr": { "$eq": ["$is_active", true] } }
        ]  
        if (data.jobroleCategoryId !== 'all' && data.jobroleCategoryId !== undefined) {
            matchArray.push({ "super_sub_category_id": data.jobroleCategoryId })
        }
        var playerdata = {
        database: 'course',
        model: 'batch_details',
        docType: 1,
        query: [
            {
              '$match': {
                'user_details.id': data.user_id, 
                'course_details.id': {
                  '$exists': true
                }, 
                'isEnable': false 
              }
            }, {
              '$unwind': {
                'path': '$course_details',
                "preserveNullAndEmptyArrays": true
              }
            }, {
              '$lookup': {
                'from': 'courses', 
                'let': {
                  'products': '$course_details.id'
                }, 
                'pipeline': [
                  {
                    '$match': {
                      '$and': matchArray
                    }
                  }
                ], 
                'as': 'coursemaster'
              }
            }, {
              '$unwind': {
                'path': '$coursemaster', 
                "preserveNullAndEmptyArrays": true
              }
            }, 
            {
              '$match': {
                'coursemaster.course_division': {
                  '$ne': 'stepenglish'
                }
              }
            }, 
            {
                "$match": {
                    "$expr": {"$eq":["$course_details.id","$coursemaster.course_id"]}
                }
            },
            {
                "$addFields": {
                    "isAccess": "$course_details.isAccess",
                    "course_img_url": "$coursemaster.course_img_url",
                    "course_name": "$coursemaster.course_name",
                    "course_description": "$coursemaster.course_description",
                    "courseBy": "$coursemaster.courseMetaData.course_by",
                    "credits": "$coursemaster.courseMetaData.credits",
                    "batch_start_date": "$batchstartdate",
                    "batch_end_date": "$batchenddate",
                    "batch_name": "$batchname",
                    "image_self_paced_learning_time": "$coursemaster.courseMetaData.self_learning_duration",
                    "instructor_lead_session_total_count": "$coursemaster.courseMetaData.live_interactions",
                    "total_mid_course_project_count": "$coursemaster.courseMetaData.course_projects",
                    "internal_assesment": "$coursemaster.courseMetaData.internal_assesments",
                    "course_id": "$coursemaster.course_id",
                    "course_type": "$coursemaster.course_type",
                    "selflearning_totalweeks": "$coursemaster.courseMetaData.selflearning_totalweeks",
                    "QA_totalweeks": "$coursemaster.courseMetaData.QA_totalweeks",
                    "batchwise_sequence": "$course_details.batchwise_sequence",
                    "order": "$coursemaster.order",
                    "isTestingMaster": "$coursemaster.isTesting",
                    "course_url_type": "$coursemaster.course_url_type",
                    "scorm_launch_url": "$coursemaster.scorm_launch_url",
                    "domain": "$coursemaster.courseMetaData.domain",
                    "ltiContentSource": "$coursemaster.ltiContentSource",
                    "ltiLaunchUrl": "$coursemaster.ltiLaunchUrl",
                    "ltiToolID": "$coursemaster.ltiToolID",
                    "assessmentExist": "$course_details.assessmentExist",
                    "assessmentScore": "$course_details.assessmentScore",
                    "updated_on": "$updated_on",
                    "created_on": "$created_on",
                    "courseStartDate": "$course_details.startDate",
                    "courseEndDate": "$course_details.endDate",
                    "semester": "$course_details.semester",
                    "batchid": "$batchid",
                    "batchType": "$batchType",
                    "batchwise_sequence_config": "$batchwise_sequence_config",
                    "programId":"$programId",
                    smemapp:"$coursemaster.courseMetaData.smeMapping",
                    version:'$coursemaster.version',
                    publishedBy:'$coursemaster.published_by',
                    publishedOn:'$coursemaster.published_on',
                    practiceOnline:"$coursemaster.courseMetaData.practiceOnline",
                    skillsAndCompetency:"$coursemaster.skillsAndCompetency"

                }
            },
            {
                "$project": {
                    "_id": 0,
                    "programId":1,
                    "courseStartDate": 1,
                    "courseEndDate": 1,
                    "semester": 1,
                    "isAccess": 1,
                    "course_img_url": 1,
                    "course_name": 1,
                    "courseBy": 1,
                    "credits": 1,
                    "batch_start_date": 1,
                    "batch_end_date": 1,
                    "batch_name": 1,
                    "image_self_paced_learning_time": 1,
                    "instructor_lead_session_total_count": 1,
                    "total_mid_course_project_count": 1,
                    "internal_assesment": 1,
                    "course_id": 1,
                    "course_type": 1,
                    "batchid": 1,
                    "user_id":data.user_id,
                    "course_description": 1,
                    "batchwise_sequence_config":1,
                     "batchwise_sequence": {
                        "$ifNull": [
                            "$batchwise_sequence",
                            null
                        ]
                    },
                    "order": 1,
                    "isTestingMaster": 1,
                    "course_url_type": 1,
                    "scorm_launch_url":1,
                    "selflearning_totalweeks": 1,
                    "QA_totalweeks":1,
                    "domain": { "$ifNull": ["$domain", ""]},
                    "ltiContentSource": {"$ifNull": [ "$ltiContentSource",""]},
                    "ltiLaunchUrl": {"$ifNull": ["$ltiLaunchUrl",""]},  
                    "ltiToolID": {"$ifNull": ["$ltiToolID",""] },
                    "batchType": 1,
                    "assessmentExist":1,
                    "assessmentScore":1,
                    "updated_on":1,
                    "created_on": 1,
                    "pgProgram": 1,
                    'smemapp':1,
                    'version':1,
                    'publishedBy':1,
                    'publishedOn':1,
                    'practiceOnline':1,
                    'skillsAndCompetency':1
                }
            }
            // {$sort:{course_name:1}}
          ]
    };
    data.semesterArr = JSON.parse(data.semesterArr)
    if (data.programId == "PRI001") {
        playerdata.query[0].$match.programId = data.programId
         if(data.semesterArr.length !=0 ){
        playerdata.query.splice(2,0,{$match:{'course_details.semester':{ $in: data.semesterArr }}})
    }
   }
    if (data.programId == "PRI002") {
        playerdata.query[0].$match.programId = data.programId
    }
    var getCourseDetailsFromBatch = await invoke.makeHttpCall("post", "aggregateData", playerdata);
    // console.log(getCourseDetailsFromBatch.data)
    if(getCourseDetailsFromBatch.data.length > 0){
        let batchId = getCourseDetailsFromBatch.data.map(item=> item.batchid)
        let courseId = getCourseDetailsFromBatch.data.map(item=> item.course_id)
        var playerDetails = {
            database: 'user',
            model: 'player_module_dtl',
            docType: 1,
            query: [
            {
              '$match': {
                'user_id': data.user_id, 
                'batchid': {
                  '$in': [... new Set(batchId)]
                }, 
                'course_id': {
                  '$in': [... new Set(courseId)]
                }
              }
            }, {
                '$addFields': {
                'course_status':'$status'
                }
            },
            {
              '$project': {
                '_id':0,
                'batchid': 1, 
                'course_id': 1, 
                'toc': 1, 
                'lastLogIndex': 1, 
                'lastModule': 1, 
                'lastTopic': 1, 
                'module_id': 1, 
                'topic_id': 1, 
                'resume_topic':1,
                'course_percentage': 1, 
                'course_status': 1, 
                'user_id': 1,
                'module': 1,
                'isTestingtrans':"$isTesting"
              }
            } 
            //{
            //   '$lookup': {
            //     'from': 'user_uploaded_doc', 
            //     'localField': 'user_id', 
            //     'foreignField': 'user_id', 
            //     'as': 'user_assignment_details'
            //   }
            // }, {
            //   '$addFields': {
            //     'assignment_batch_details': '$user_assignment_details.files', 
            //     'project_batch_details': '$user_assignment_details.projectActivity'
            //   }
            // }
          ]
        }
        // console.log(JSON.stringify(playerDetails.query))
        var getuserCoursedata = await invoke.makeHttpCall("post", "aggregateData", playerDetails);
        var getmastercoursedetails = {
            database: 'wca',
            model: 'module_details',
            docType: 1,
            query:[
                {
                  '$match': {
                    'courseid': {
                      '$in': courseId
                    }
                    //coursestatus : "true"
                  }
                }, {
                  '$unwind': {
                    'path': '$coursedetails', 
                    'preserveNullAndEmptyArrays': true
                  }
                }, {
                  '$addFields': {
                    'link': {
                      '$arrayElemAt': [
                        '$coursedetails.moduledetails.link', 0
                      ]
                    }, 
                    'course_id':"$courseid",
                    'checklevel': {
                      '$cond': {
                        'if': {
                          '$ifNull': [
                            '$coursedetails.module', false
                          ]
                        }, 
                        'then': true, 
                        'else': false
                      }
                    }
                  }
                }, {
                  '$group': {
                    '_id': '$courseid', 
                    'checklevel': {
                      '$first': '$checklevel'
                    }, 
                    'link': {
                      '$first': '$link'
                    }, 
                    'course_id': {
                      '$first': '$courseid'
                    }
                  }
                }, {
                  '$project': {
                    '_id': 0, 
                    'course_id': 1, 
                    'checklevel': 1, 
                    'link': 1
                  }
                }
              ]
        }
        var getmasterCoursedata = await invoke.makeHttpCall("post", "aggregateData", getmastercoursedetails);
        var Activity_data = await getActivitiesDatas(data);
        var liveclassroomNdQuiz_data= await getIndustryNdQuizActivities(data);
        var assessment_data= await getassessment(data);
        console.log(getmasterCoursedata.data.length,"master")
        console.log(getuserCoursedata.data.length,"gg")
        console.log(getCourseDetailsFromBatch.data.length,"sss")
        if(getuserCoursedata.data.length == getmasterCoursedata.data.length){
           let combinedData =  getCourseDetailsFromBatch.data.map(itm => ({
            ...getuserCoursedata.data.find((item) => (item.course_id === itm.course_id && item.batchid === itm.batchid) && item),
            ...itm
          }));
        var courseCompleteCount = 0,courseinprogressCount = 0,courseallCount = 0,usercourseList = [];
        let semesterArr = [];
        //console.log(JSON.stringify(combinedData))
        for(let element of combinedData){
            if(element.module !== undefined && !element.isTestingtrans){
                element.isTesting  = element.isTestingMaster;
                var moduleDtl = element.module.find(el=>{
                    return element.module_id == el.id
                })
                if(moduleDtl != undefined && moduleDtl.week == '100'){
                    var getIA1ScheduleDateRes =  await getIA1ScheduleDate(element)
                    if(getIA1ScheduleDateRes.success){
                        let currentDateTime = moment().toISOString()
                        if(currentDateTime > getIA1ScheduleDateRes.message){
                            var resume_topic = "/NoAssessmentPage/index.html"
                            element.resume_topic = resume_topic
                        }
                    }
                }
            if (element.batchType == 'Upskill') {
                if (moment().isAfter(element.batch_start_date) && moment().isBefore(element.batch_end_date)) {
                    // Ongoing Batch
                    element.current_week_count = Math.floor(getDaysBetweenDates(element.batch_start_date, moment(), true));
                } else if (moment().isAfter(element.batch_end_date)) {
                    // Ended Batch
                    element.current_week_count = Math.floor(getDaysBetweenDates(element.batch_start_date, element.batch_end_date, true));
                } else {
                    // Batch has not started
                    element.current_week_count = 0;
                }
                 element.actual_total_week = Math.floor(getDaysBetweenDates(element.batch_start_date, element.batch_end_date, false));
            } else {
                element.current_week_count = element.batch_start_date ? getcurrentWeek(element.batch_start_date,element.batch_end_date,true) :0
                element.actual_total_week = element.batch_start_date ? getcurrentWeek(element.batch_start_date,element.batch_end_date,false) :0
            }
            element.wishlisted = ""
            element.wishlist_id = ""
            element.course_week_Percent = Math.round(weekProgressValue({current_week_count:element.current_week_count,actual_total_week:element.actual_total_week}))
            element.progress_class = progressCircleClass(element.course_percentage)
            element.link = element.resume_topic ? element.resume_topic : getmasterCoursedata.data.filter(item => item.course_id == element.course_id)[0].link
            element.checklevel =  getmasterCoursedata.data.filter(item => item.course_id == element.course_id)[0].checklevel
            if(element.course_status == "suspend" || element.course_status == "completed" || element.course_status == "incomplete" || element.course_status == "start"){
                courseallCount++
            }
            if(element.course_status == "completed"){
                courseCompleteCount++
            }
            if(element.course_status == "suspend" || element.course_status == "incomplete" || element.course_status == "start"){
                courseinprogressCount++
            }
            let currentDate =moment(new Date()).format('YYYY-MM-DD')
            element.courseStartDate =moment(element.courseStartDate).add(5,'hours').add(30,'minutes').format('YYYY-MM-DD');
            element.courseEndDate =  moment(element.courseEndDate).add(5,'hours').add(30,'minutes').format('YYYY-MM-DD')
            if(data.programId =="PRI001"){
             if(data.request_type == "ongoing"){
                if (currentDate >= element.courseStartDate && currentDate <= element.courseEndDate) {
                       usercourseList.push(element)
                    }
                }else if(data.request_type == "completed"){
                    if(element.courseEndDate < currentDate ){
                        usercourseList.push(element)
                    }
                }else{
                    usercourseList.push(element)
                }
            } else{
               if(requestType.includes(element.course_status)){
              usercourseList.push(element)
            }
           }
           let startOfDate =moment(new Date()).toISOString()
           let currentDateTime = moment().add(5, 'd').endOf('day').toISOString();
           element.activityRingAlert = 0;
           element.assessmentData={};

            if (Activity_data && Activity_data.length) {
                if (Activity_data[0].performActivity && Activity_data[0].performActivity.length) {
                    Activity_data[0].performActivity.forEach(a => {
                        if (element.course_id == a.course_id && (a.activityenddate) >= (startOfDate) && (a.activityenddate) <= (currentDateTime)) {
                            if (a.submit_status == "notsubmitted") {
                                element.activityRingAlert = 1
                            }
                        }
                    })
                }
                if (Activity_data[0].projectActivity && Activity_data[0].projectActivity.length) {
                    Activity_data[0].projectActivity.forEach(a => {
                        if (element.course_id == a.course_id && (a.activityenddate >= startOfDate) && (a.activityenddate <= currentDateTime)) {
                            if (a.submit_status == "notsubmitted") {
                                element.activityRingAlert = 1
                            }
                        }
                    })
                }
                if (Activity_data[0].files && Activity_data[0].files.length) {
                    Activity_data[0].files.forEach(a => {
                        if (element.course_id == a.course_id && (a.activityenddate) >= (startOfDate) && (a.activityenddate) <= (currentDateTime)) {
                            if (a.submit_status == "notsubmitted") {
                                element.activityRingAlert = 1
                            }
                        }
                    })
                }
            }
            let startdateoftime = momentTime().tz("Asia/Kolkata").startOf('day').toISOString()
            let currentdateoftime = momentTime().tz("Asia/Kolkata").toISOString();

            if (liveclassroomNdQuiz_data && liveclassroomNdQuiz_data.length && liveclassroomNdQuiz_data[0].activity_details ) {
            liveclassroomNdQuiz_data[0].activity_details.forEach(a => {
                if(a.activitytype == "Quiz"){
                        var quizAlertStartAt = moment(a.startdate).tz("Asia/Kolkata").startOf('day').toISOString()
                        var endDate = momentTime(a.enddate).tz("Asia/Kolkata").toISOString()
                        if (element.course_id == a.courseid
                            && (startdateoftime >= quizAlertStartAt)
                            && (endDate >= currentdateoftime)) {
                                    element.activityRingAlert = 1
                            }
                        }
                        });
                    }

            // let startdateoftime = moment().startOf('day').toISOString()
            // let startdateoftime = momentTime().tz("Asia/Kolkata").startOf('day').toISOString()
            //let testfurturedate1 = moment().endOf('day');
            // let currentdateoftime = moment().toISOString();
            // let currentdateoftime = momentTime().tz("Asia/Kolkata").toISOString();
        //     let currentdateoftime2 = moment.utc().toISOString();
        //    let currentdateoftime3 = momentTime().tz("Asia/Kolkata").toISOString();
        //    let currentdateoftime4 = momentTime("2022-12-01T04:51:17.590Z").tz("Asia/Kolkata").startOf('day').toISOString();
           
            
            // console.log("teststartdate1-------------", teststartdate1)
            // console.log("testfurturedate1-------------", testfurturedate1)
            element.liveClassRingAlert = 0
            if (liveclassroomNdQuiz_data && liveclassroomNdQuiz_data.length && liveclassroomNdQuiz_data[0].activity_details) {
                liveclassroomNdQuiz_data[0].activity_details.forEach(a => {
                  if( a.activitytype == "Live Classroom"){
                    // var activityAlertStartAt = moment(a.startdate).startOf('day').toISOString()
                    var activityAlertStartAt = moment(a.startdate).tz("Asia/Kolkata").startOf('day').toISOString()
                    // console.log("activityAlertStartAt->", activityAlertStartAt)
                    // console.log("startdate->", a.startdate)
                    // console.log("startdateoftime->", startdateoftime)
                    // console.log("a.coursename->", a.coursename, "currentdateoftime->", currentdateoftime)
                    // console.log("moment().startOf('day')->", moment().startOf('day'), "moment()->", moment())
                    var endDate = momentTime(a.enddate).tz("Asia/Kolkata").toISOString()
                    if (element.course_id == a.courseid
                        && (startdateoftime >= activityAlertStartAt)
                        // && new Date(a.startdate).getTime() <= new Date(testfurturedate1).getTime() 
                        && (endDate >= currentdateoftime)) {
                        if (a.hasOwnProperty("attendencedetails") == false) {
                            element.liveClassRingAlert = 1
                        }
                        //  else if (a.attendencedetails.length) {
                        //     let attendanceData = a.attendencedetails.find((e) => { e.UserId == data.user_id && e.Attendence == "No" })
                        //     if (attendanceData) {
                        //         element.liveClassNotification = 1
                        //     }
                        // }
                    }
                  }
                });
            }
            if (assessment_data && assessment_data.message.length) {
                assessment_data.message.forEach(a => {
                    var activityAlertStartAt = moment(a.startdate).tz("Asia/Kolkata").startOf('day').toISOString()
                    var endDate = momentTime(a.enddate).tz("Asia/Kolkata").toISOString()
                    if (element.course_id == a.course_id
                        && (startdateoftime >= activityAlertStartAt)
                        && (endDate >= currentdateoftime)) {
                        const usr = a.learner_details.find(x => x.user_id === data.user_id);
                        if (usr) {                            
                            element.assessmentData ={
                                "startdate": a.startdate,
                                "enddate": a.enddate,
                                "assessment_id": a.assessment_id,
                                "assessment_name": a.assessment_name,
                                "question_paper": a.question_paper,
                                "test_type": a.test_type
                            }
                        }
                        }
                });
            }
        }
        }
    if (usercourseList.length) {
                // --------------- job role filter ----------------------------

        
        const courseArray = getCourseDetailsFromBatch.data;
        // console.log(getCourseDetailsFromBatch.data)
        // sequence new flow - based on category level3  - COMPLETED TAB
        let supersubCategoryArray = []
        if (data.jobroleCategoryId!='all' && data.jobroleCategoryId!=undefined){
            supersubCategoryArray = [];
            supersubCategoryArray.push(data.jobroleCategoryId)
        }

                
                let batchwiseSeq = false;
                if (data.jobroleCategoryId == 'all') {
                    var find_batchwiseSeq = _.find(courseArray, { batchwise_sequence_config: true });
                    console.log("find_batchwiseSeq", find_batchwiseSeq)
                    if (find_batchwiseSeq != undefined) {
                        supersubCategoryArray = [];
                        batchwiseSeq = true;
                    }
                }
                //
                if (courseArray.length && supersubCategoryArray.length) {
                    // console.log("dat",supersubCategoryArray)
                    supersubCategoryArray = _.uniq(supersubCategoryArray)
                    var sequenceData = {
                        database: 'course',
                        model: 'course_super_sub_category',
                        docType: 1,
                        query: [{ $match: { "super_sub_category_id": { $in: supersubCategoryArray }, "sequence.course_id": { $exists: true } } },
                        { $addFields: { "sequence.createdOn": "$created_on" } },
                        { $project: { "created_on": 1, "sequence": 1 } },
                        { $sort: { "created_on": 1 } }
                        ]
                    }
                    let level3CategoryResponse = await invoke.makeHttpCall("post", "aggregateData", sequenceData);
                    if (level3CategoryResponse && level3CategoryResponse.data.length) {
                        let categoryData = _.map(level3CategoryResponse.data, 'sequence');
                        categoryData.forEach(categElement => {
                            categElement.forEach(seqElement => {
                                let objIndex = courseArray.findIndex((obj => obj.course_id == seqElement.course_id));
                                if (objIndex != -1) {
                                    if (!courseArray[objIndex].categoryCreatedOn) {
                                        courseArray[objIndex].categoryCreatedOn = seqElement.createdOn
                                        courseArray[objIndex].order = seqElement.order
                                    }
                                }
                            })
                        })
                        // usercourseList = usercourseList.map((item, i) => Object.assign({}, item, courseArray[i]));
                        usercourseList = _.orderBy(usercourseList, ['categoryCreatedOn', 'order'], ['asc']);
                    } else {
                        //normal flow
                        // usercourseList = usercourseList.map((item, i) => Object.assign({}, item, courseArray[i]));
                        usercourseList = _.orderBy(usercourseList, ['order'], ['asc']);

                    }
                    // sequence code end    
                } 
                // existing code command for course sequencing 
                // else {
                //     // console.log("inside")
                //     if (usercourseList[0].batchwise_sequence_config) {
                //         usercourseList = _.orderBy(usercourseList, ['batchwise_sequence'], ['asc']);
                //     } else {
                //         usercourseList = _.orderBy(usercourseList, ['order'], ['asc']);
                //     }
                // }
                var count = usercourseList.length 
                // //----------- course sequ changes ---
                if (data.programId == "PRI002") {
                    const batchwiseTrue = usercourseList.filter(detail => detail.batchwise_sequence_config == true)
                    const batchwiseFalse = usercourseList.filter(detail => detail.batchwise_sequence_config == false)
                    const sortedTrueArr = _.orderBy(batchwiseTrue, ['updated_on'], ['desc'])
                    const sortedFalseArr = _.orderBy(batchwiseFalse, ['created_on'], ['desc'])
                    usercourseList = [...sortedTrueArr, ...sortedFalseArr]
                }
                else {
                    usercourseList = _.orderBy(usercourseList, ['semester'], ['asc'])
                    semesterArr = [...new Set(usercourseList.map(item => item.semester))]
                }
                if (data.pageNumber != 'all') {
                    const startIndex = (parseInt(data.pageNumber)) * parseInt(data.limit);
                    const endIndex = startIndex + parseInt(data.limit);
                    usercourseList = usercourseList.slice(startIndex, endIndex);
                }
            }
        // return false
           return {usercourseList, semesterArr,
            ongoing:courseinprogressCount,all:courseallCount,completed:courseCompleteCount,totalCount:count}
        }else{
         return false
        }
    }else{
        return false
       }

     } catch (error) {
    return error
}
}

let getIA1ScheduleDate = async (params)=>{
    try{
        var readData = {
            database: 'course',
            model: 'activity_details',
            docType: 1,
            query: [
                { $match: { batchid: params.batchid, courseid: params.course_id}},
                { $unwind: "$moduledetails"},
                { $match:{"moduledetails.id": parseInt(params.module_id)}},
                { $project: { topic: { $arrayElemAt: [ "$moduledetails.topicdetails", 0] }, _id:0 }},
            ]
        };
        var readDataRes = await invoke.makeHttpCall("post", "aggregateData", readData);
        if(readDataRes.data && readDataRes.data.length > 0){
            if(typeof readDataRes.data[0].topic.enddate == 'undefined'){
                return { success: true, message: null }
            }else{
                return { success: true, message: readDataRes.data[0].topic.enddate }
            }
        }
    }catch(error){
        return { success: false, message: error}
    }
}

let ongoing_batchlearnerdashboard = async (data) => {
    try {

        var check_data = {
            database: 'user',
            model: 'player_module_dtl',
            docType: 1,
            query: [
                { $match: { "user_id": data.user_id, "status": "completed" } },
                // { $unwind: { "path": "$course_dtl", "preserveNullAndEmptyArrays": true } },
                // { $match: { "user_id": data.user_id, "course_dtl.status": "completed" } },
                { $group: { _id: "null", "course_id": { "$addToSet": "$course_id" } } },
                { $project: { "course_id": "$course_id", "_id": 0 } }
            ]
        };
        var get_player_course = await invoke.makeHttpCall("post", "aggregateData", check_data);
        var match_course;
        if (get_player_course.data[0]) {
            if (get_player_course.data[0].course_id != undefined) {
                match_course = get_player_course.data[0].course_id;
            } else {
                match_course = [''];
            }
        } else {
            match_course = [''];
        }
        let matchArray = [
            { $expr: { $in: ["$course_id", "$$products"] } }, 
            { "$expr": { "$eq": ["$is_published", true] } }, 
            { "$expr": { "$eq": ["$is_active", true] } }
        ]
        let jobRoleMappedData = [];
        if (data.jobroleCategoryId != 'all' && data.jobroleCategoryId != undefined) {
            let jobroleDataForCourse = await getJobRoleDataForCourse(data) // ----- for job role filter course
            if (jobroleDataForCourse && jobroleDataForCourse.success && jobroleDataForCourse.data && jobroleDataForCourse.data.length) {
                jobroleDataForCourse.data.map(function (myObj) {
                    jobRoleMappedData.push(...myObj.course_details)
                });
            }
            matchArray.push({ "super_sub_category_id": data.jobroleCategoryId })
        }
        var ongoing_postingdata = {
            database: 'course',
            model: 'batch_details',
            docType: 1,
            query: [
                {
                    $match: {
                        "user_details.id": data.user_id , "course_details.id": { $exists: true } ,
                        "isEnable" : false
                    }
                },
                { $addFields: { batchstart: { $dateToString: { format: "%Y-%m-%d", date: "$batchstartdate" } }, batchend: { $dateToString: { format: "%Y-%m-%d", date: "$batchenddate" } } } },
                {
                    $lookup: {
                        from: "courses",
                        let: { products: "$course_details.id" },
                        pipeline: [
                            { $match: { $and: matchArray } },
                        ],
                        as: "batch_course_details"
                    }
                },
                { $addFields: {"sequence_course_details":"$course_details"}},
                { $unwind: { "path": "$course_details", "preserveNullAndEmptyArrays": true } },
                { $match: { "course_details.id": { $nin: match_course } } },
                { $unwind: { "path": "$batch_course_details", "preserveNullAndEmptyArrays": true } },
                { $match: { "batch_course_details.course_id": { $nin: match_course } } },
                { $addFields: { "batch_course_id": "$batch_course_details.course_id" } },
                {
                    $group: {
                        _id: "$_id",
                        "instructur_details": { $first: "$instructur_details" },
                        "user_details": { $first: "$user_details" },
                        "batch_course_id": { $first: "$batch_course_id" },
                        "batchname": { $first: "$batchname" },
                        "batchdescription": { $first: "$batchdescription" },
                        "batchstartdate": { $first: "$batchstartdate" },
                        "batchenddate": { $first: "$batchenddate" },
                        "isTeams": { $first: "$isTeams" },
                        "created_on": { $first: "$created_on" },
                        "batchid": { $first: "$batchid" },
                        "batchstart": { $first: "$batchstart" },
                        "batchend": { $first: "$batchend" },
                        "batchwise_sequence_config": { $first: "$batchwise_sequence_config" },
                        "sequence_course_details":{ $first:"$sequence_course_details"},
                        "batch_course_details": {
                            $addToSet: {
                                "_id": "$batch_course_details._id",
                                "course_content_details": "$batch_course_details.course_content_details",
                                "parent_sub_category_id": "$batch_course_details.parent_sub_category_id",
                                "category_id": "$batch_course_details.parent_sub_category_id",
                                "super_sub_category_id": "$batch_course_details.super_sub_category_id",
                                "catalogue_id": "$batch_course_details.catalogue_id",
                                "course_name": "$batch_course_details.course_name",
                                "course_description": "$batch_course_details.course_description",
                                "course_long_description": "$batch_course_details.course_long_description",
                                "course_img_url": "$batch_course_details.course_img_url",
                                "pre_requisite": "$batch_course_details.pre_requisite",
                                "preview_video": "$batch_course_details.preview_video",
                                "author_details": "$batch_course_details.author_details",
                                "coursepartner_details": "$batch_course_details.coursepartner_details",
                                "takeway_details": "$batch_course_details.takeway_details",
                                "courseMetaData":"$batch_course_details.courseMetaData",
                                "certificate_name": "$batch_course_details.certificate_name",
                                "course_mode": "$batch_course_details.course_mode",
                                "course_type": "$batch_course_details.course_type",
                                "course_language": "$batch_course_details.course_language",
                                "feed_back": "$batch_course_details.feed_back",
                                "drm": "$batch_course_details.drm",
                                "user_role": "$batch_course_details.user_role",
                                "user_id": "$batch_course_details.user_id",
                                "order":"$batch_course_details.order",
                                "user_name": "$batch_course_details.user_name",
                                "version": "$batch_course_details.version",
                                "location": "$batch_course_details.location",
                                "course_start_datetime": "$batch_course_details.course_start_datetime",
                                "course_end_datetime": "$batch_course_details.course_end_datetime",
                                "advertised_start": "$batch_course_details.advertised_start",
                                "course_video_url": "$batch_course_details.course_video_url",
                                "social_sharing_url": "$batch_course_details.social_sharing_url",
                                "certificate_display_behaviour": "$batch_course_details.certificate_display_behaviour",
                                "certificates_show_before_end": "$batch_course_details.certificates_show_before_end",
                                "certificate_html_view_enabled": "$batch_course_details.certificate_html_view_enabled",
                                "has_any_active_web_certificate": "$batch_course_details.has_any_active_web_certificate",
                                "lowest_passing_grade": "$batch_course_details.lowest_passing_grade",
                                "mobile_available": "$batch_course_details.mobile_available",
                                "visible_to_staff_only": "$batch_course_details.visible_to_staff_only",
                                "enrollment_start": "$batch_course_details.enrollment_start",
                                "enrollment_end": "$batch_course_details.enrollment_end",
                                "invitation_only": "$batch_course_details.invitation_only",
                                "max_student_enrollments_allowed": "$batch_course_details.max_student_enrollments_allowed",
                                "announcement": "$batch_course_details.announcement",
                                "catalog_visibility": "$batch_course_details.catalog_visibility",
                                "short_description": "$batch_course_details.short_description",
                                "self_paced": "$batch_course_details.self_paced",
                                "marketing_url": "$batch_course_details.marketing_url",
                                "certificate_available_date": "$batch_course_details.certificate_available_date",
                                "article_count": "$batch_course_details.article_count",
                                "downloadable_resource_count": "$batch_course_details.downloadable_resource_count",
                                "course_level": "$batch_course_details.course_level",
                                "step_towards": "$batch_course_details.step_towards",
                                "rating": "$batch_course_details.rating",
                                "price": "$batch_course_details.price",
                                "course_category": "$batch_course_details.course_category",
                                "created_by": "$batch_course_details.created_by",
                                "updated_by": "$batch_course_details.updated_by",
                                "admin_id": "$batch_course_details.admin_id",
                                "is_published": "$batch_course_details.is_published",
                                "learner_count": "$batch_course_details.learner_count",
                                "is_active": "$batch_course_details.is_active",
                                "published_by": "$batch_course_details.published_by",
                                "publisher_id": "$batch_course_details.publisher_id",
                                "updated_by_id": "$batch_course_details.updated_by_id",
                                "course_id": "$batch_course_details.course_id",
                                "created_at": "$batch_course_details.created_at",
                                "updated_at": "$batch_course_details.updated_at",
                                "published_on": "$batch_course_details.published_on",
                                "published_on_date": "$batch_course_details.published_on_date",
                                "course_division": "$batch_course_details.course_division",
                                "isTesting": "$batch_course_details.isTesting"
                            }
                        }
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
                { "$addFields":{
                    "batch_course_details":{
                        "$filter":{
                            "input": "$batch_course_details",
                            "as": "batch_course_detail",
                            "cond": { "$ne":["$$batch_course_detail.course_division","stepenglish"]}
                        }
                    }
                } },
                { $addFields: { "batch_course_id": "$batch_course_details.course_id" } },
                { $addFields: { "isTesting": "$batch_course_details.isTesting" } },
                {
                    $project: {
                        batch_id: "$batchid", "batch_course_details": "$batch_course_details", "activity_info": "$activity_course_details",
                        "all_course_id": "$batch_course_id", batch_start_date: "$batchstartdate", batchenddate: "$batchenddate", instructor_details: "$instructur_details", batch_name: "$batchname", batch_description: "$batchdescription",
                        batchwise_sequence_config: "$batchwise_sequence_config","sequence_course_details":1,"isTesting":1
                    }
                }
            ]
        };
        let responsedata = await invoke.makeHttpCall("post", "aggregateData", ongoing_postingdata);
        var perform_data = responsedata.data;
        var batch_details = [];
        let supersubCategoryArray = [];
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
            if(all_course_arr && all_course_arr.length) {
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
                { $addFields: { assignment_batch_details: "$user_assignment_details.files" } },
                { $addFields: { project_batch_details: "$user_assignment_details.projectActivity" } }
                ]
            }
            let playeranduseruploaddoc = await invoke.makeHttpCall("post", "aggregateData", useruploadeddocdata);
            for (const iterator of perform_data) {
                // for (const seciterator of iterator.activity_info) {
                //     for (const literator of seciterator.moduledetails) {
                //         if (iterator.batch_course_details.length > 0) {
                //             for (const matchiterator of iterator.batch_course_details) {
                //                 let userProjectCount=0
                //                 var check_project_total_count = _.filter(literator.topicdetails, { "activitytype": "Project","courseid": matchiterator.course_id})
                //                 if (check_project_total_count && check_project_total_count.length>0){
                //                     //6930-issue fix- for project incorrect count
                //                     for (const loopnew of check_project_total_count){
                //                         let isexistlearner =  _.filter(loopnew.learners, { "id" : data.user_id })
                //                         if (isexistlearner && isexistlearner.length>0){
                //                             userProjectCount = check_project_total_count.length
                //                         }
                //                     }
                //                 }
                //                 var check_assignment_total_count = _.filter(literator.topicdetails, { "activitytype": "Assignment","courseid": matchiterator.course_id})
                                // if (matchiterator.total_mid_course_project_count != undefined) {
                                //     matchiterator.total_mid_course_project_count = matchiterator.total_mid_course_project_count + userProjectCount
                //                 }
                //                 else {
                                    // matchiterator.total_mid_course_project_count = userProjectCount
                //                 }
                //                 if (matchiterator.assignment_total_count != undefined) {
                //                     matchiterator.assignment_total_count = matchiterator.assignment_total_count + check_assignment_total_count.length
                //                 }
                //                 else {
                //                     matchiterator.assignment_total_count = check_assignment_total_count.length
                //                 }
                //             }
                //         }
                //     }
                // }
                if (iterator.batch_course_details.length > 0) {
                    for (const secniterator of iterator.batch_course_details) {
                        var format_data = {
                            courseid: secniterator.course_id,
                            user_id: data.user_id
                        }
                                                // --------------------------------------------
                                                var coursePresent = _.find(iterator.activity_info, { "courseid": secniterator.course_id})
                                                if(coursePresent){
                                                    let userProjectCount=0
                                                    // secniterator.total_mid_course_project_count = 0;
                                                    secniterator.assignment_total_count = 0;
                        
                                                    for (const literator of coursePresent.moduledetails) {
                                                    var check_project_total_count = _.filter(literator.topicdetails, { "activitytype": "Project","courseid": secniterator.course_id})
                                                    if (check_project_total_count && check_project_total_count.length>0){
                                                        for (const loopnew of check_project_total_count){
                                                            let isexistlearner =  _.filter(loopnew.learners, { "id" : data.user_id })
                                                            if (isexistlearner && isexistlearner.length){
                                                                userProjectCount = userProjectCount + 1;
                                                            }
                                                        }
                                                    }
                                                    var check_assignment_total_count = _.filter(literator.topicdetails, { "activitytype": "Assignment","courseid": secniterator.course_id})
                                                        // secniterator.total_mid_course_project_count = userProjectCount
                                                    if (secniterator.assignment_total_count != undefined) {
                                                        secniterator.assignment_total_count = secniterator.assignment_total_count + check_assignment_total_count.length
                                                    }
                                                    else {
                                                        secniterator.assignment_total_count = check_assignment_total_count.length
                                                    }
                                                }
                                                }
                                                // ------------------------------------------- 
                        var check_instructor_lead_session_count = await getTopicAttendanceDetailsByUsername(format_data);
                        if (check_instructor_lead_session_count.data != undefined) {
                            secniterator.image_instructor_lead_session_time = JSON.stringify(check_instructor_lead_session_count.data.instructor_lead_hours)
                        }
                        else {
                            secniterator.image_instructor_lead_session_time = ""
                        }
                        var check_modules = _.find(wcadata.data, { courseid: secniterator.course_id })
                        if (check_modules != undefined) {
                            secniterator.total_module_count = check_modules.coursedetails.length
                            for (const topiciterator of check_modules.coursedetails) {
                                if (secniterator.total_topic_count == undefined) {
                                    secniterator.total_topic_count = topiciterator.moduledetails.length
                                }
                                else {
                                    secniterator.total_topic_count = secniterator.total_topic_count + topiciterator.moduledetails.length
                                }
                            }
                            secniterator.week_total_count = check_modules.coursedetails.length
                            // secniterator.image_self_paced_learning_time = ""
                            secniterator.total_duration = check_modules.coursetime;
                            // secniterator.credits = check_modules.credits ? check_modules.credits : 0;
                            secniterator.image_instructor_lead_session_time = check_modules.image_instructor_lead_session_time ? check_modules.image_instructor_lead_session_time : 0;
                            // // // secniterator.image_self_paced_learning_time = check_modules.image_self_paced_learning_time ? check_modules.image_self_paced_learning_time : 0;
                            // secniterator.internal_assesment = check_modules.internal_assesment ? check_modules.internal_assesment : 0;  
                            secniterator.internal_assesment_completed = check_modules.internal_assesment_completed ? check_modules.internal_assesment_completed : 0;  
                        }
                        else {
                            secniterator.total_module_count = 0
                            secniterator.total_topic_count = 0
                            secniterator.week_total_count = 0
                            // secniterator.credits =  0
                            secniterator.image_instructor_lead_session_time = 0;
                            // secniterator.image_self_paced_learning_time = 0;
                            // secniterator.internal_assesment = 0;
                            secniterator.internal_assesment_completed = 0;
                        }
                        if (check_instructor_lead_session_count.success == true) {
                            // secniterator.instructor_lead_session_total_count = 0;
                            // secniterator.instructor_lead_session_total_count = check_instructor_lead_session_count.data.Activity.length;
                            var get_instructor_led = await get_instructor_led_data(format_data);
                            secniterator.instructor_lead_session_completed_count = get_instructor_led.length
                        }
                        else {
                            // secniterator.instructor_lead_session_total_count = 0;
                            secniterator.instructor_lead_session_completed_count = 0;
                        }
                        if (playeranduseruploaddoc.data.length > 0) {
                            var get_project_submitted_count  =_.filter(playeranduseruploaddoc.data[0].project_batch_details[0], function(o) { return o.course_id == secniterator.course_id &&  o.submit_status != "notsubmitted"});
                            if (get_project_submitted_count && get_project_submitted_count.length) {
                                        secniterator.completed_mid_course_project_count = get_project_submitted_count.length
                            }else {
                                secniterator.completed_mid_course_project_count = 0
                            }
                            var get_self_paced_learning_progression = _.find(playeranduseruploaddoc.data, { course_id: secniterator.course_id });
                            if (get_self_paced_learning_progression != undefined) {
                                secniterator.course_status = get_self_paced_learning_progression.status
                                secniterator.self_paced_learning_progression = get_self_paced_learning_progression.course_percentage
                                secniterator.progress_class = progressCircleClass(secniterator.self_paced_learning_progression)
                                secniterator.lastLogIndex = get_self_paced_learning_progression.lastLogIndex
                                secniterator.toc = get_self_paced_learning_progression.toc==undefined?check_modules.toc:get_self_paced_learning_progression.toc
                                if(get_self_paced_learning_progression&&get_self_paced_learning_progression.status&&(get_self_paced_learning_progression.status=='completed')){
                                    secniterator.resume_topic = check_modules.coursedetails[0].moduledetails[0].link
                                }else{
                                    secniterator.resume_topic = get_self_paced_learning_progression.resume_topic==undefined?check_modules.coursedetails[0].moduledetails[0].link:get_self_paced_learning_progression.resume_topic
                                }
                                secniterator.lastTopic = get_self_paced_learning_progression.lastTopic==undefined?check_modules.coursedetails[0].moduledetails[0].topicname:get_self_paced_learning_progression.lastTopic
                                secniterator.lastModule = get_self_paced_learning_progression.lastModule==undefined?check_modules.coursedetails[0].modulename:get_self_paced_learning_progression.lastModule
                                var checklevel=false;
                                console.log(check_modules)
                                if(check_modules.coursedetails[0].module){
                                    checklevel=true
                                }else{
                                    checklevel=false
                                }
                                secniterator.checklevel =checklevel //get_self_paced_learning_progression.checklevel
                                secniterator.module_id = get_self_paced_learning_progression.module_id==undefined?check_modules.coursedetails[0].id.toString():get_self_paced_learning_progression.module_id
                                secniterator.topic_id = get_self_paced_learning_progression.topic_id==undefined?check_modules.coursedetails[0].moduledetails[0].id.toString():get_self_paced_learning_progression.topic_id
                                var passed_module_count = _.filter(get_self_paced_learning_progression.module, { "status": "Passed" });
                                secniterator.week_completed_count = passed_module_count.length
                                secniterator.completed_module_count = passed_module_count.length
                                secniterator.current_week_count = iterator.batch_start_date ? getcurrentWeek(iterator.batch_start_date,iterator.batchenddate,true) :0
                                secniterator.actual_total_week = iterator.batch_start_date ? getcurrentWeek(iterator.batch_start_date,iterator.batchenddate,false) :0
                                secniterator.course_week_Percent = weekProgressValue({current_week_count:secniterator.current_week_count,current_week_count:secniterator.current_week_count})
                                var count = 0;
                                for (const topiterator of get_self_paced_learning_progression.module) {
                                    var check_topic_count = _.filter(topiterator.topic, { "status": "Passed" })
                                    count = count + check_topic_count.length
                                }
                                secniterator.completed_topic_count = count
                            }
                            else {
                                secniterator.self_paced_learning_progression = "0"
                                secniterator.progress_class = progressCircleClass(secniterator.self_paced_learning_progression)
                                secniterator.completed_module_count = 0
                            }
                            var findassignment;
                                if (playeranduseruploaddoc.data[0].user_assignment_details.length != 0) {
                                    findassignment  =_.filter(playeranduseruploaddoc.data[0].user_assignment_details[0].files, function(o) { return o.course_id == secniterator.course_id &&  o.submit_status != "notsubmitted"});
                                if (findassignment && findassignment.length) {
                                    secniterator.assignment_submitted_count = findassignment.length
                                }else {
                                    secniterator.assignment_submitted_count = 0
                                }
                                }else {
                                    secniterator.assignment_submitted_count = 0
                                }
                                var get_course_percentage = _.find(playeranduseruploaddoc.data, {course_id : secniterator.course_id})
                                if(get_course_percentage != undefined){
                                    var checklevel=false;
                                    if(check_modules.coursedetails[0].module){
                                        checklevel=true
                                    }else{
                                        checklevel=false
                                    }
                                    secniterator.course_percentage = get_course_percentage.course_percentage
                                    secniterator.lastLogIndex = get_course_percentage.lastLogIndex
                                    secniterator.toc = get_course_percentage.toc==undefined?check_modules.toc:get_course_percentage.toc
                                    secniterator.resume_topic = get_course_percentage.resume_topic==undefined?check_modules.coursedetails[0].moduledetails[0].link:get_course_percentage.resume_topic
                                    secniterator.lastModule = get_course_percentage.lastModule==undefined?check_modules.coursedetails[0].modulename:get_course_percentage.lastModule
                                    secniterator.lastTopic = get_course_percentage.lastTopic==undefined?check_modules.coursedetails[0].moduledetails[0].topicname:get_course_percentage.lastTopic
                                    secniterator.checklevel = checklevel//get_course_percentage.checklevel
                                    secniterator.module_id = get_course_percentage.module_id==undefined?check_modules.coursedetails[0].id.toString():get_course_percentage.module_id
                                    secniterator.topic_id = get_course_percentage.topic_id==undefined?check_modules.coursedetails[0].moduledetails[0].id.toString():get_course_percentage.topic_id
                                }
                                else{
                                    secniterator.course_percentage = "0",
                                    secniterator.lastLogIndex = "0",
                                    secniterator.toc = check_modules.toc
                                    secniterator.resume_topic = check_modules.coursedetails[0].moduledetails[0].link
                                    secniterator.lastTopic = check_modules.coursedetails[0].moduledetails[0].topicname
                                    secniterator.lastModule = check_modules.coursedetails[0].modulename
                                    secniterator.checklevel = checklevel
                                    secniterator.module_id = check_modules.coursedetails[0].moduledetails[0].parent.toString()
                                    secniterator.topic_id = check_modules.coursedetails[0].moduledetails[0].id.toString()
                                    
                                }
                        }
                        else {
                            secniterator.completed_mid_course_project_count = 0
                            secniterator.self_paced_learning_progression = "0"
                            secniterator.progress_class = progressCircleClass(secniterator.self_paced_learning_progression)
                            secniterator.completed_module_count = 0
                            secniterator.assignment_submitted_count = 0
                        }
                        var forumdata = {
                            database: 'user',
                            model: 'comment_status',
                            docType: 1,
                            query: [{ $match: { "course_details.course_id": secniterator.course_id, "batch_details.batch_id": iterator.batch_id } }, { $addFields: { courseid: "$course_details.course_id" } }]
                        }
                        let discussiondata = await invoke.makeHttpCall("post", "aggregateData", forumdata);
                        if (discussiondata.data.length > 0) {
                            var check = _.filter(discussiondata.data, { "courseid": secniterator.course_id });
                            if (check.length > 0) {
                                var check_active_thread_length = _.filter(check, { is_active: true })
                                secniterator.thread_count = 0
                                for (const secoiterator of check_active_thread_length) {
                                    if (secoiterator.batch_details && secoiterator.batch_details.batch_id != undefined) {
                                        if (all_batch_id.includes(secoiterator.batch_details.batch_id) == true) {
                                            secniterator.thread_count = secniterator.thread_count + 1
                                            for (const thirditerator of secoiterator.comment_details) {
                                                if (thirditerator.nodebb_response != undefined) {
                                                    if (thirditerator.nodebb_response.toPid != 0) {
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
                        }
                        else {
                            secniterator.thread_count = 0
                            secniterator.reply_count = 0
                            secniterator.comment_count = 0
                        }

                        // --------------- job role filter ---------------------------- 
                        // let isJobRoleCourse = true;
                        // if (data.jobroleCategoryId != 'all' && data.jobroleCategoryId != undefined &&
                        //     jobRoleMappedData && jobRoleMappedData.length) {
                        //     var checkForJobRole = _.find(jobRoleMappedData, { id: secniterator.course_id, jobRoleId: data.jobroleCategoryId })
                        //     if (!checkForJobRole) {
                        //         isJobRoleCourse = false;
                        //     }
                        // }
                        // if (isJobRoleCourse) {

                        let isJobRoleCourse = false;
                        if(data.jobroleCategoryId && secniterator.super_sub_category_id && secniterator.super_sub_category_id.length) {
                            let isCoursePresentForJobRole = secniterator.super_sub_category_id.filter(val => {return val == data.jobroleCategoryId})
                            if(isCoursePresentForJobRole && isCoursePresentForJobRole.length) isJobRoleCourse = true
                        }
                        if (isJobRoleCourse || !data.jobroleCategoryId || data.jobroleCategoryId == 'all') {
                        // --------------- job role filter ----------------------------
                         //batchwise Sequence implementation
                         console.log("iterator.batchwise_sequence",iterator.batchwise_sequence_config)
                         if(iterator.batchwise_sequence_config){
                             // allign_json.batchwise_sequence = secniterator.batchwise_sequence
                             let findbatchCourse = _.find(iterator.sequence_course_details,{id:secniterator.course_id})
                             if(findbatchCourse!=undefined){
                                 secniterator.batchwise_sequence = findbatchCourse.batchwise_sequence
                             }
                         }
                         //
                        var allign_json = await form_data(secniterator)
                        allign_json.batchid = iterator.batch_id
                        allign_json.batch_name = iterator.batch_name
                        allign_json.batch_start_date= iterator.batch_start_date
                        allign_json.batch_end_date= iterator.batchenddate
                        allign_json.batchwise_sequence_config = iterator.batchwise_sequence_config
                        if (secniterator && secniterator.super_sub_category_id &&  
                            secniterator.super_sub_category_id.length && data.jobroleCategoryId=='all' && data.jobroleCategoryId!=undefined){
                            secniterator.super_sub_category_id.forEach(superElement =>{
                                supersubCategoryArray.push(superElement)
                            })
                        }
                        batch_details.push(allign_json);
                    }
                    }
                }
            }
          }
        }
        const key = "course_id";
        const courseArray = [...new Map(batch_details.map(item =>
            [item[key], item])).values()];
        // sequence new flow - based on category level3  - ONGOING TAB
        if (data.jobroleCategoryId!='all' && data.jobroleCategoryId!=undefined){
            supersubCategoryArray = [];
            supersubCategoryArray.push(data.jobroleCategoryId)
        }
        //batchwise Sequence implementation
        let batchwiseSeq = false;
        if (data.jobroleCategoryId=='all'){
            var find_batchwiseSeq = _.find(courseArray, { batchwise_sequence_config: true });
            console.log("find_batchwiseSeq",find_batchwiseSeq)
            if (find_batchwiseSeq != undefined) {
                supersubCategoryArray = [];
                batchwiseSeq = true;
            }
        }
        if (courseArray.length && supersubCategoryArray.length){
            supersubCategoryArray = _.uniq(supersubCategoryArray)
            var sequenceData = {
                database: 'course',
                model: 'course_super_sub_category',
                docType: 1,
                query: [{ $match: { "super_sub_category_id": { $in: supersubCategoryArray } , "sequence.course_id" : {$exists:true} } },
                    {$addFields: {"sequence.createdOn" : "$created_on"}},
                    { $project: { "created_on": 1, "sequence": 1 } },
                    {$sort : { "created_on": 1}}
                ]
            }
            let level3CategoryResponse = await invoke.makeHttpCall("post", "aggregateData", sequenceData);
            if (level3CategoryResponse && level3CategoryResponse.data.length) {
                let categoryData = _.map(level3CategoryResponse.data, 'sequence');
                categoryData.forEach(categElement => {
                    categElement.forEach(seqElement => {
                        let objIndex = courseArray.findIndex((obj => obj.course_id == seqElement.course_id)); 
                        if (objIndex!=-1){
                            if (!courseArray[objIndex].categoryCreatedOn){
                                courseArray[objIndex].categoryCreatedOn = seqElement.createdOn
                                courseArray[objIndex].order = seqElement.order
                            }
                        }
                    })
                })
                let sortArray1 = _.orderBy(courseArray, ['categoryCreatedOn','order'], ['asc']);
                return sortArray1
            }else{
                //normal flow
                let sortArray2 = _.orderBy(courseArray, ['order'], ['asc']);
                return sortArray2
            }
        // sequence code end    
        }else{
            //batchwise Sequence implementation
            if(batchwiseSeq){
                let sortArray4 = _.orderBy(courseArray, ['batchwise_sequence'], ['asc']);
                return sortArray4
            }else{
                //normal flow(first level)
                let sortArray3 = _.orderBy(courseArray, ['order'], ['asc']);
                return sortArray3
            }
        }
    } catch (error) {
        return error
    }
};

function getDaysBetweenDates(startDate, endDate, flag) {
    var dayfirst,daylast;
    if(flag){
        dayfirst = getDiffDays(startDate,new Date());
        daylast = getDiffDays(startDate,endDate)

        if(dayfirst <= daylast){
            return dayfirst
        }
        if(dayfirst >= daylast){
            return daylast
        }
    }

    if(!flag){
        return getDiffDays(startDate,endDate)
    }
    
    function getDiffDays(startDate,endDate){
        let currDay = new Date(startDate);
        let actualDay = new Date(endDate);
        let diffDays = moment(actualDay).diff(currDay)/86400000;
        diffDays = Math.abs(diffDays) + 1
        // const diffTime = Math.abs(actualDay - currDay);
        // const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
        return diffDays;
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
let getCourseStatus=async(params)=>{
    try {
        //console.log(params)
        var postdata = {
            database: 'user',
            model: 'player_module_dtl',
            docType: 1,
            query: { user_id: params.user_id,course_id:params.course_id,batchid:params.batchid }
        };
        let responsedata = await invoke.makeHttpCall("post", "readData", postdata);
        console.log(responsedata.data)
        if (responsedata && responsedata.data.length) {
            return ({ success: true, message: responsedata.data })
        } else {
            return { success: false, message: [] }
        }
    } catch (error) {
        console.log(error)
        return {success:false,message:'No Record found'}
    }
}
function progressCircleClass(splearning){
    return splearning<= 40?"start":splearning<= 70?"midway":"end"
} 
function weekProgressValue(weekVal){
    return ((100 * (weekVal.current_week_count!==null?weekVal.current_week_count:0)) / (weekVal.actual_total_week!==null?weekVal.actual_total_week:1))
}
let getActivitiesDatas = async (data) => {
    try {
        let matchData = {
            database: 'user',
            model: 'user_uploaded_doc',
            docType: 1,
            query: [{ $match: { "user_id": data.user_id } }
            ]
        }
        let matchResponse = await invoke.makeHttpCall("post", "aggregateData", matchData);
        if (matchResponse.data && matchResponse.data.length) {
            return matchResponse.data
        } else {
            return []
        }
    } catch (error) {
        error = (error.message) ? error.message : error
        return {success:false,message:error};
    }
}

let getIndustryNdQuizActivities = async (data) => {
    try {
        var postdata = {
            database: 'course',
            model: 'batch_details',
            docType: 1,
            query: [
                {
                    "$match": {
                        "user_details.id": data.user_id
                    }
                },
                {
                    "$lookup": {
                        "from": "activity_details",
                        "localField": "batchid",
                        "foreignField": "batchid",
                        "as": "result"
                    }
                },
                {
                    "$unwind": "$result"
                },
                {
                    "$unwind": "$result.moduledetails"
                },
                {
                    "$unwind": "$result.moduledetails.topicdetails"
                },
                {
                    "$match": {
                        "result.moduledetails.topicdetails.status": "true"
                    }
                },
                {
                    "$match": {

                        "result.moduledetails.topicdetails.activitytype": {$in:["Live Classroom","Quiz"]}
                    }
                },
                {
                    "$group": { "_id": null, "activity_details": { "$push": "$result.moduledetails.topicdetails" }}
                },
            ]
        };
        let activityData = await invoke.makeHttpCall("post", "aggregateData", postdata);
        if(activityData && activityData.data.length){
            return activityData.data
        }else{
            return []
        }
    } catch (error) {
        error = (error.message) ? error.message : error
        return {success:false,message:error};
    }
}
let getassessment=async(data)=>{
    try {
        var postdata = {
            database: 'user',
            model: 'assessment_schedule',
            docType: 1,
            query: { 'learner_details.user_id': data.user_id,"is_active": true }
        };
        let responsedata = await invoke.makeHttpCall("post", "readData", postdata);
        if (responsedata && responsedata.data.length) {
            return ({ success: true, message: responsedata.data })
        } else {
            return { success: false, message: [] }
        }
    } catch (error) {
        return {success:false,message:'No Record found'}
    }
}
let updateBannerFlag = async (params) => {
    try {
        var postdata = {
            database: 'user',
            model: 'users_v2',
            docType: 1,
            query: {
                "filter": { user_id: params.userId },
                "update": { $set: { 'integratedBanner': params.bannerFlag } }
            }
        };
        let responsedata = await invoke.makeHttpCall("post", "insert", postdata);
        if (responsedata && responsedata.data) {
            return { success: true, message: "Flag updated" }
        } else {
            return { success: false, message: "Update Failed" }
        }
    } catch (error) {
        return { success: false, message: 'No Record found' }
    }
}

let getFinalScoreReport = async (userId, courseType, batchId, courseId) => {
    try {
        var postData = {
            database: 'user',
            model: courseType,
            docType: 1,
            query: [
                { $match: { "batchId": batchId, "courseId": courseId, "userId": userId } }
            ]
        }
        if (courseType == "channelPartnerGradingReport" || courseType == "softSkillsAssessmentReport" || courseType == "ITCourseAssessmentReport" || courseType == "coreEngineeringGradingReport") {
            postData.query.push({ $project: { _id: 0, finalScore: "$finalScore" } })
        }
        var responseData = await invoke.makeHttpCall('post', 'aggregateData', postData)
        if (responseData && responseData.data && responseData.data.length > 0) {
            return { success: true, data: responseData.data }
        } else {
            return { success: false, data: [] }
        }
    } catch (error) {
        console.log("errorrrr", error);
        error = (error.message) ? error.message : error;
        return { success: false, error: error };
    }
}

let finalScoremathRound=(value)=>{
    const decimalPart = value - Math.floor(value)
   if (decimalPart >= 0.5) {
        return Math.ceil(value)
      } else {
        return Math.floor(value)
      }
    }
module.exports = {
    learner_dashboard_count,
    all_batchlearnerdashboard,
    getTopicAttendanceDetailsByUsername,
    get_instructor_led_data,
    completed_batchlearnerdashboard,
    ongoing_batchlearnerdashboard,
    getCourseStatus,
    courseForusers,
    getActivitiesDatas,
    getIndustryNdQuizActivities,
    updateBannerFlag,
    getFinalScoreReport,
    finalScoremathRound
}