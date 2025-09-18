const invoke = require("../../lib/http/invoke");
var connection = require('../../config');
const util = require('util');
const query = util.promisify(connection.query).bind(connection);
var asyncLoop = require('node-async-loop');
var mySqlPro = require('../../lib/util/http');
var moment = require('moment');
// const fetch = require("node-fetch");
var elsService = require('./els')

let _ = require('lodash')
let viewcourse = async (data) => {
    try {
            const rows = await query("select * from courses where course_id in (" + JSON.stringify(data.course_id) + ")");
            // Sonar qube fix --> rows.length >= 0 changed to rows.length > 0
            if (rows.length > 0) {
                // review and rating ------------------
                var postdata = {
                    database: 'course',
                    model: 'review_and_rating',
                    docType: 1,
                    query: [
                        {
                            $match: {
                                course_id: data.course_id,
                                is_active: true
                            }
                        },
                        {
                            $lookup: {
                                from: "faq",
                                localField: "course_id",
                                foreignField: "course_id",
                                as: "faq"
                            }
                        }
                    ]
                };
                let dataa = await invoke.makeHttpCall("post", "aggregateData", postdata);
                var rating_faq = dataa.data;
                rows[0].review_and_faq = rating_faq

                // topic data  --------------------
                /* 
                var postdata1 = {
                    database: 'wca',
                    model: 'module_details',
                    docType: 1,
                    query: [{ $match: { courseid: data.course_id } },
                        {
                            $unwind: "$coursedetails",
                        }, { $match: { "coursedetails.modulestatus": "true" } },
                        {
                            $unwind: "$coursedetails.moduledetails",
                        }, { $match: { "coursedetails.moduledetails.topicstatus": "true" } },
                        {
                            "$group": {
                                "_id": "$coursedetails.modulename",
                                "moduleData": { "$push": "$coursedetails" },
                            }
                        },
                        {
                            $project: {
                                _id: 0, moduleData: "$moduleData"
                            }
                        }
                    ]
                };
                let timeData = await invoke.makeHttpCall("post", "aggregateData", postdata1);
                if(timeData && timeData.data && timeData.data.length) {
                    rows[0].topicData = timeData.data;
                } else rows[0].topicData = [];
                */
                //-----------------------------------

                // ----------- get enrolled student count ---------
                /*
                let getLearnerCount = await getLearnerCountData(data);
                if (getLearnerCount && getLearnerCount.success && getLearnerCount.message.length) {
                    rows[0].totalLearners = getLearnerCount.message[0].count;
                }
                */
                //---------------------------------------------------

                // ------------- get course enrolled status ---------
                /* 
                let getEnrolledStatus;
                if(data.user_id != "admin") getEnrolledStatus = await getCourseEnrolledStatus(data);
                if (getEnrolledStatus && getEnrolledStatus.success && getEnrolledStatus.message.length) {
                    rows[0].course_enrollment_status = getEnrolledStatus.message[0].status_reason;
                }
                */
                //--------------------------------------------------

                //Get Category Name
                var category_id = JSON.parse(rows[0].category_id)
                if (category_id && category_id.length) {
                    category_id = category_id[category_id.length-1]

                    var postdata2 = {
                        database: 'course',
                        model: 'course_category',
                        docType: 1,
                        query: [
                            { $match: { category_id: category_id } }
                        ]
                    };
                    let category_details = await invoke.makeHttpCall("post", "aggregateData", postdata2);
                    if (category_details && category_details.data && category_details.data.length) {
                        rows[0].category_name = category_details.data[0].category_name
                    }

                }
                // ----------------- Get Category Name end 

                // Get course_sub_category Name
                var course_sub_category_id = JSON.parse(rows[0].parent_sub_category_id)
                if (course_sub_category_id && course_sub_category_id.length) {
                    course_sub_category_id = course_sub_category_id[course_sub_category_id.length-1]

                    var postdata3 = {
                        database: 'course',
                        model: 'course_sub_category',
                        docType: 1,
                        query: [
                            { $match: { sub_category_id: course_sub_category_id } }
                        ]
                    };
                    var sub_category_details = await invoke.makeHttpCall("post", "aggregateData", postdata3);
                    if (sub_category_details && sub_category_details.data && sub_category_details.data.length) {
                        rows[0].sub_category_name = sub_category_details.data[0].sub_category_name
                    }
                }
                // ----------------- Get course_sub_category Name end

                // Get course_super_sub_category Name
                var super_sub_category_id = JSON.parse(rows[0].super_sub_category_id)
                if (super_sub_category_id && super_sub_category_id.length) {
                    super_sub_category_id = super_sub_category_id[super_sub_category_id.length-1]

                    var postdata4 = {
                        database: 'course',
                        model: 'course_super_sub_category',
                        docType: 1,
                        query: [
                            { $match: { super_sub_category_id: super_sub_category_id } }
                        ]
                    };
                    var super_sub_category_details = await invoke.makeHttpCall("post", "aggregateData", postdata4);
                    if (super_sub_category_details && super_sub_category_details.data && super_sub_category_details.data.length) {
                        rows[0].super_sub_category_name = super_sub_category_details.data[0].super_sub_category_name
                    }
                }
                // ----------------- Get course_super_sub_category Name end

                // Get catalogue Name
                var catalogue_id = JSON.parse(rows[0].catalogue_id)
                if (catalogue_id && catalogue_id.length) {
                    catalogue_id = catalogue_id[catalogue_id.length-1]

                    var postdata5 = {
                        database: 'course',
                        model: 'catalogue',
                        docType: 1,
                        query: [
                            { $match: { catalogue_id: catalogue_id } }
                        ]
                    };
                    let catalogue_details = await invoke.makeHttpCall("post", "aggregateData", postdata5);
                    if (catalogue_details && catalogue_details.data && catalogue_details.data.length) {
                        rows[0].catalogue_name = catalogue_details.data[0].catalogue_name
                    }
                }
                // ----------------- Get catalogue Name
                // var course_category = rows[0].course_category
                // var course_type = rows[0].course_type
                // const freq_bought_together = await query("select * from courses where course_category in (" + JSON.stringify(course_category) + ")");
                // const people_also_viewed = await query("select * from courses where course_type in (" + JSON.stringify(course_type) + ")");
                // rows[0].frequently_bought_together = freq_bought_together;
                // rows[0].people_also_viewed = people_also_viewed;
                rows[0].author_details = JSON.parse(rows[0].author_details)
                rows[0].course_content_details = JSON.parse(rows[0].course_content_details)
                rows[0].parent_sub_category_id = JSON.parse(rows[0].parent_sub_category_id)
                rows[0].category_id = JSON.parse(rows[0].category_id)
                rows[0].coursepartner_details = JSON.parse(rows[0].coursepartner_details)
                rows[0].takeway_details = JSON.parse(rows[0].takeway_details)
                rows[0].pre_requisite = JSON.parse(rows[0].pre_requisite)
                rows[0].super_sub_category_id = JSON.parse(rows[0].super_sub_category_id)
                rows[0].catalogue_id = JSON.parse(rows[0].catalogue_id)
                rows[0].drm = JSON.parse(rows[0].drm)
                // for (const iterator of rows[0].frequently_bought_together) {
                //     iterator.author_details = JSON.parse(iterator.author_details);
                //     iterator.course_content_details = JSON.parse(iterator.course_content_details);
                //     iterator.parent_sub_category_id = JSON.parse(iterator.parent_sub_category_id);
                //     iterator.category_id = JSON.parse(iterator.category_id);
                //     iterator.coursepartner_details = JSON.parse(iterator.coursepartner_details);
                //     iterator.takeway_details = JSON.parse(iterator.takeway_details);
                //     iterator.pre_requisite = JSON.parse(iterator.pre_requisite)
                //     iterator.super_sub_category_id = JSON.parse(iterator.super_sub_category_id)
                //     iterator.catalogue_id = JSON.parse(iterator.catalogue_id)
                // }
                // for (const iteratora of rows[0].people_also_viewed) {
                //     iteratora.author_details = JSON.parse(iteratora.author_details);
                //     iteratora.course_content_details = JSON.parse(iteratora.course_content_details);
                //     iteratora.parent_sub_category_id = JSON.parse(iteratora.parent_sub_category_id);
                //     iteratora.category_id = JSON.parse(iteratora.category_id);
                //     iteratora.coursepartner_details = JSON.parse(iteratora.coursepartner_details);
                //     iteratora.takeway_details = JSON.parse(iteratora.takeway_details);
                //     iteratora.pre_requisite = JSON.parse(iteratora.pre_requisite)
                //     iteratora.super_sub_category_id = JSON.parse(iteratora.super_sub_category_id)
                //     iteratora.catalogue_id = JSON.parse(iteratora.catalogue_id)
                // }
                return rows[0];
            }
            else {
                return false
            }
    }
    catch (err) {
        console.log(err);
    }
};

// gets total students enrolled for course
let getLearnerCountData = async (params) => {
    try {
        var postdata = {
            database: 'user',
            model: 'user_course_enrollment',
            docType: 1,
            query: [
                {
                    $match:
                    {
                        $and:
                            [
                                { is_active: true },
                                { status: true },
                                { course_id: params.course_id },
                                { status_reason: "Approved" }
                            ]
                    }
                },
                {
                    $group: {
                        _id: "$course_id",
                        count: { $sum: 1 }
                    }
                },
                { $project: { course_id: "$_id", count: 1, _id: 0 } }
            ]
        };
        let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
        if (responsedata && responsedata.data) {
            return ({ success: true, message: responsedata.data })
        } else {
            return false
        }
    } catch (error) {
        // Sonar qube fix --> error should be returned for response
        return error
        // throw error
    }
}

// gets course enrolled status
let getCourseEnrolledStatus = async (params) => {
    try {
        var postdata = {
            database: 'user',
            model: 'user_course_enrollment',
            docType: 1,
            query: [
                {
                    $match:
                    {
                        $and:
                            [
                                { is_active: true },
                                { status: true },
                                { course_id: params.course_id },
                                { user_id: params.user_id }
                            ]
                    }
                }
            ]
        };
        let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
        if (responsedata && responsedata.data) {
            return ({ success: true, message: responsedata.data })
        } else {
            return false
        }
    } catch (error) {
        // Sonar qube fix --> error should be returned for response
        return error
        // throw error
    }
}

// Learner Course
let usercourse = async (data) => {
    try {
        var postdata = {
            database: 'course',
            model: 'user_course_mapping',
            docType: 0,
            query: { user_id: data.user_id }
        };
        let responsedata = await invoke.makeHttpCall("post", "readData", postdata);
        let getCoursePlayerStatus = await getCoursePlayerStatusData(data)
        if (responsedata.data != "") {
            var response = responsedata.data.course_id;
            let stringifiedValues = JSON.stringify(response).replace(/\[|\]/g,'');
            const rows = await query("select * from courses where course_id in (" + stringifiedValues + ") and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC");
            // Sonar qube fix --> length should be greater than zero not greater than and equal to
            if (rows.length > 0) {
                for (const iterator of rows) { 
                    iterator.author_details = JSON.parse(iterator.author_details);
                    iterator.course_content_details = JSON.parse(iterator.course_content_details);
                    iterator.parent_sub_category_id = JSON.parse(iterator.parent_sub_category_id);
                    iterator.category_id = JSON.parse(iterator.category_id);
                    iterator.coursepartner_details = JSON.parse(iterator.coursepartner_details);
                    iterator.takeway_details = JSON.parse(iterator.takeway_details);
                    iterator.pre_requisite = JSON.parse(iterator.pre_requisite)
                    iterator.super_sub_category_id = JSON.parse(iterator.super_sub_category_id)
                    iterator.catalogue_id = JSON.parse(iterator.catalogue_id)
                    // //iterator.published_on = JSON.parse(iterator.published_on)
                    if (getCoursePlayerStatus != false) {
                        var findCourseStatus = _.find(getCoursePlayerStatus.message, { course_id: iterator.course_id })
                        iterator.coursePlayerStatus = findCourseStatus
                    }
                }
                return rows;
            }
            else {
                return false
            }
        }
        else {
            return false
        }
    }
    catch (err) {
        console.log(err);
    }
};

let getCoursePlayerStatusData = async (params) => {
    try {
        var postdata = {
            database: 'user',
            model: 'player_status',
            docType: 0,
            query: { user_obj_id: params.user_id }
        };
        let responsedata = await invoke.makeHttpCall("post", "readData", postdata);
        if (responsedata.data && responsedata && responsedata.data.course_dtl) {
            return ({ success: true, message: responsedata.data.course_dtl })
        } else {
            return false
        }
    } catch (error) {
        // Sonar qube fix --> error should be returned for response
        return error
        // throw error
    }
}

let getallcategory = async (data) => {
    try {
        var return_arr = [];
        for (const iterator of data.group_id) {
            var postdata = {
                database: 'course',
                model: 'course_group_mapping',
                docType: 0,
                query: { group_id: iterator, is_active: true }
            };
            let responsedata = await invoke.makeHttpCall("post", "readData", postdata);
            if (responsedata.data != "") {
                var response = responsedata.data;
                var post_data = {
                    database: 'course',
                    model: 'course_category',
                    docType: 1,
                    query: [{ $match: { "category_id": { $in: response.category_id } } }]
                };
                let dataa = await invoke.makeHttpCall("post", "aggregateData", post_data);
                if (dataa.data != "") {
                    if (return_arr.length == 0) {
                        return_arr = dataa.data;
                    }
                    else {
                        for (const iteratora of dataa.data) {
                            var findCategoryStatus = _.find(return_arr, { category_id: iteratora.category_id })
                            if(findCategoryStatus == undefined){
                                return_arr.push(iteratora);
                            }
                        }
                    }
                }
            }
        }
        return return_arr;
    }
    catch (err) {
        console.log(err);
    }
};

let getsubcategory = async (data) => {
    try {
        var category_arr = [];
        var resp_arr = [];
        var post_data = {
            database: 'course',
            model: 'course_sub_category',
            docType: 1,
            query: [{ $match: { "parent_category_id": { $in: [data.category_id] }, is_active: true } }]
        };
        let dataa = await invoke.makeHttpCall("post", "aggregateData", post_data);
        if (dataa.data != "") {
            for (const iterator of dataa.data) {
                category_arr.push(iterator.sub_category_id)
            }
            var check_course_count = {
                database: 'course',
                model: 'category_course_count',
                docType: 1,
                query: [{$match:{ input_id: {$in : category_arr} } }]
            }
            let resp_data = await invoke.makeHttpCall("post", "aggregateData", check_course_count);
            var count_data = resp_data.data;
            for (const iteratora of dataa.data) {
                var check_count = _.find(count_data, { input_id: iteratora.sub_category_id })
                if (check_count != undefined) {
                    iteratora.course_count = check_count.course_count
                }
                else {
                    iteratora.course_count = 0
                }   
            }
            var get_child_data = {
                database: 'course',
                model: 'course_super_sub_category',
                docType: 1,
                query: { is_active: true }
            };
            let res_data = await invoke.makeHttpCall("post", "readData", get_child_data);
            if (res_data.data.length > 0) {
                // Sonar qube fix --> check_child is defined but not used
                // var check_child = 
                await asyncLoop(dataa.data, async function (iterator, callback) {
                    var sub_category_data = iterator;
                    var super_sub_category_data = res_data.data;
                    var check_parent = _.find(super_sub_category_data, { parent_sub_category_id: [sub_category_data.sub_category_id] })
                    if (check_parent == undefined) {
                        sub_category_data.is_child = false
                    }
                    else {
                        sub_category_data.is_child = true
                    }
                    resp_arr.push(sub_category_data);
                    callback();
                }, async function (err) {
                    if (err) {
                        return err;
                    } else {
                        return resp_arr
                    }
                })
                if (resp_arr.length > 0) {
                    return resp_arr
                }
                else {
                    return [];
                }
            }
        }
        else {
            return [];
        }
    }
    catch (err) {
        console.log(err);
    }
};

let getsupersubcategory = async (data) => {
    try {
        var category_arr = [];
        var post_data = {
            database: 'course',
            model: 'course_super_sub_category',
            docType: 1,
            query: [{ $match: { "parent_sub_category_id": { $in: [data.sub_category_id] }, is_active: true } }]
        };
        let dataa = await invoke.makeHttpCall("post", "aggregateData", post_data);
        if (dataa.data != "") {
            for (const iterator of dataa.data) {
                category_arr.push(iterator.super_sub_category_id)
            }
            var check_course_count = {
                database: 'course',
                model: 'category_course_count',
                docType: 1,
                query: [{$match:{ input_id: {$in : category_arr} } }]
            }
            let resp_data = await invoke.makeHttpCall("post", "aggregateData", check_course_count);
            var count_data = resp_data.data;
            for (const iteratora of dataa.data) {
                var check_count = _.find(count_data, { input_id: iteratora.super_sub_category_id })
                if (check_count != undefined) {
                    iteratora.course_count = check_count.course_count
                }
                else {
                    iteratora.course_count = 0
                }   
            }
            return dataa.data
        }
        else {
            return [];
        }
    }
    catch (err) {
        console.log(err);
    }
};

let getsubcategorycourses = async (data) => {
    // try {
    //     data.input_type.toLowerCase(); data.input_type.trim();
    //     var limit_record = 10;
    //     var skip_record = parseInt(data.pagenumber) * parseInt(limit_record);
    //     if (data.input_type == "category") {
    //         const rows = await query("select * from courses where category_id REGEXP" + JSON.stringify(data.input_id) + " and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record);
    //         // const rows = await query("select * from courses where category_id in ('[" + JSON.stringify(data.input_id) + "]') and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record);
    //         if (rows.length >= 0) {
    //             for (const iterator of rows) {
    //                 iterator.author_details = JSON.parse(iterator.author_details);
    //                 iterator.course_content_details = JSON.parse(iterator.course_content_details);
    //                 iterator.parent_sub_category_id = JSON.parse(iterator.parent_sub_category_id);
    //                 iterator.category_id = JSON.parse(iterator.category_id);
    //                 iterator.coursepartner_details = JSON.parse(iterator.coursepartner_details);
    //                 iterator.takeway_details = JSON.parse(iterator.takeway_details);
    //                 iterator.pre_requisite = JSON.parse(iterator.pre_requisite)
    //                 // //iterator.published_on = JSON.parse(iterator.published_on)
    //             }
    //             return rows;
    //         }
    //         else {
    //             return false
    //         }
    //     }
    //     else if (data.input_type == "subcategory") {
    //         const rows = await query("select * from courses where parent_sub_category_id REGEXP" + JSON.stringify(data.input_id) + " and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record);
    //         // const rows = await query("select * from courses where parent_sub_category_id in ('[" + JSON.stringify(data.input_id) + "]') and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record);
    //         if (rows.length >= 0) {
    //             for (const iterator of rows) {
    //                 iterator.author_details = JSON.parse(iterator.author_details);
    //                 iterator.course_content_details = JSON.parse(iterator.course_content_details);
    //                 iterator.parent_sub_category_id = JSON.parse(iterator.parent_sub_category_id);
    //                 iterator.category_id = JSON.parse(iterator.category_id);
    //                 iterator.coursepartner_details = JSON.parse(iterator.coursepartner_details);
    //                 iterator.takeway_details = JSON.parse(iterator.takeway_details);
    //                 iterator.pre_requisite = JSON.parse(iterator.pre_requisite)
    //                 //iterator.published_on = JSON.parse(iterator.published_on)
    //             }
    //             return rows;
    //         }
    //         else {
    //             return false
    //         }
    //     }
    //     else if (data.input_type == "supersubcategory") {
    //         const rows = await query("select * from courses where super_sub_category_id REGEXP" + JSON.stringify(data.input_id) + " and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record);
    //         if (rows.length >= 0) {
    //             for (const iterator of rows) {
    //                 iterator.author_details = JSON.parse(iterator.author_details);
    //                 iterator.course_content_details = JSON.parse(iterator.course_content_details);
    //                 iterator.parent_sub_category_id = JSON.parse(iterator.parent_sub_category_id);
    //                 iterator.super_sub_category_id = JSON.parse(iterator.super_sub_category_id)
    //                 iterator.catalogue_id = JSON.parse(iterator.catalogue_id);
    //                 iterator.category_id = JSON.parse(iterator.category_id);
    //                 iterator.coursepartner_details = JSON.parse(iterator.coursepartner_details);
    //                 iterator.takeway_details = JSON.parse(iterator.takeway_details);
    //                 iterator.pre_requisite = JSON.parse(iterator.pre_requisite)
    //                 //iterator.published_on = JSON.parse(iterator.published_on)
    //             }
    //             return rows;
    //         }
    //         else {
    //             return false
    //         }
    //     } 
    //     else {
    //         return "Invalid Input type"
    //     }
    // }
    try {
        data.input_type.toLowerCase(); data.input_type.trim();
        var limit_record = 10;
        var skip_record = parseInt(data.pagenumber) * parseInt(limit_record);
        var query1;
        data.course_type = data.course_type.replace(/'/g, '"')
        data.course_type = JSON.parse(data.course_type);
        if(data.course_type.length > 0){
            data.course_type = data.course_type.toString();
            data.course_type = data.course_type.replace(/,/g, '","');
        }
        if (data.input_type == "catalogue") {
            if (data.pagenumber != "undefined") {
                // query1 = "select * from courses where catalogue_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record;
                if (data.course_type.length > 0 && data.search_string != "undefined"){
                    query1 = "select * from courses where catalogue_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name REGEXP '^" + data.search_string + "' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record;
                }
                else if(data.course_type.length > 0){
                    query1 = "select * from courses where catalogue_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record;
                }
                else if(data.search_string != "undefined"){
                    query1 = "select * from courses where catalogue_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name REGEXP '^" + data.search_string + "' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record;
                }
                else{
                    query1 = "select * from courses where catalogue_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record;
                }
            }
            else {
                // query1 = "select * from courses where catalogue_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC ";
                if (data.course_type.length > 0 && data.search_string != "undefined"){
                    query1 = "select * from courses where catalogue_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name REGEXP '^" + data.search_string + "' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC ";
                }
                else if(data.course_type.length > 0){
                    query1 = "select * from courses where catalogue_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC ";
                }
                else if(data.search_string != "undefined"){
                    query1 = "select * from courses where catalogue_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name REGEXP '^" + data.search_string + "' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC ";
                }
                else{
                    query1 = "select * from courses where catalogue_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC ";
                }
            }
        }
        else if (data.input_type == "category") {
            if (data.pagenumber != "undefined") {
                // query1 = "select * from courses where category_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record;
                if (data.course_type.length > 0 && data.search_string != "undefined"){
                    query1 = "select * from courses where category_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name REGEXP '^" + data.search_string + "' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record;
                }
                else if(data.course_type.length > 0){
                    query1 = "select * from courses where category_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record;
                }
                else if(data.search_string != "undefined"){
                    query1 = "select * from courses where category_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name REGEXP '^" + data.search_string + "' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record;
                }
                else{
                    query1 = "select * from courses where category_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record;
                }
            }
            else {
                // query1 = "select * from courses where category_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC ";
                if (data.course_type.length > 0 && data.search_string != "undefined"){
                    query1 = "select * from courses where category_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name REGEXP '^" + data.search_string + "' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC ";
                }
                else if(data.course_type.length > 0){
                    query1 = "select * from courses where category_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC ";
                }
                else if(data.search_string != "undefined"){
                    query1 = "select * from courses where category_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name REGEXP '^" + data.search_string + "' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC ";
                }
                else{
                    query1 = "select * from courses where category_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC ";
                }
            }
        }
        else if (data.input_type == "subcategory") {
            if (data.pagenumber != "undefined") {
                // query1 = "select * from courses where parent_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record;
                if (data.course_type.length > 0 && data.search_string != "undefined"){
                    query1 = "select * from courses where parent_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name REGEXP '^" + data.search_string + "' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record;
                }
                else if(data.course_type.length > 0){
                    query1 = "select * from courses where parent_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record;
                }
                else if(data.search_string != "undefined"){
                    query1 = "select * from courses where parent_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name REGEXP '^" + data.search_string + "' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record;
                }
                else{
                    query1 = "select * from courses where parent_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record;
                }
            }
            else {
                // query1 = "select * from courses where parent_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC ";
                if (data.course_type.length > 0 && data.search_string != "undefined"){
                    query1 = "select * from courses where parent_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name REGEXP '^" + data.search_string + "' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC ";
                }
                else if(data.course_type.length > 0){
                    query1 = "select * from courses where parent_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC ";
                }
                else if(data.search_string != "undefined"){
                    query1 = "select * from courses where parent_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name REGEXP '^" + data.search_string + "' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC ";
                }
                else{
                    query1 = "select * from courses where parent_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC ";
                }
            }
        }
        else if (data.input_type == "supersubcategory") {
            if (data.pagenumber != "undefined") {
                // query1 = "select * from courses where super_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record;
                if (data.course_type.length > 0 && data.search_string != "undefined"){
                    query1 = "select * from courses where super_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name REGEXP '^" + data.search_string + "' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record;
                }
                else if(data.course_type.length > 0){
                    query1 = "select * from courses where super_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record;
                }
                else if(data.search_string != "undefined"){
                    query1 = "select * from courses where super_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name REGEXP '^" + data.search_string + "' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record;
                }
                else{
                    query1 = "select * from courses where super_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record;
                }
            }
            else {
                // query1 = "select * from courses where super_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC ";
                if (data.course_type.length > 0 && data.search_string != "undefined"){
                    query1 = "select * from courses where super_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name REGEXP '^" + data.search_string + "' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC ";
                }
                else if(data.course_type.length > 0){
                    query1 = "select * from courses where super_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC ";
                }
                else if(data.search_string != "undefined"){
                    query1 = "select * from courses where super_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name REGEXP '^" + data.search_string + "' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC ";
                }
                else{
                    query1 = "select * from courses where super_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC ";
                }
            }
        }
        else {
            return "Invalid Input type"
        }
        query1 = query1.replace(/\\/g,'');
        const rows = await query(query1);
        if (rows.length > 0) {
            for (const iterator of rows) {
                iterator.author_details = JSON.parse(iterator.author_details);
                iterator.course_content_details = JSON.parse(iterator.course_content_details);
                iterator.parent_sub_category_id = JSON.parse(iterator.parent_sub_category_id);
                iterator.category_id = JSON.parse(iterator.category_id);
                iterator.coursepartner_details = JSON.parse(iterator.coursepartner_details);
                iterator.takeway_details = JSON.parse(iterator.takeway_details);
                iterator.pre_requisite = JSON.parse(iterator.pre_requisite)
                iterator.super_sub_category_id = JSON.parse(iterator.super_sub_category_id)
                iterator.catalogue_id = JSON.parse(iterator.catalogue_id)
                //iterator.published_on = JSON.parse(iterator.published_on)
            }
            return rows;
        }
        else {
            return []
        }
    }
    catch (err) {
        console.log(err);
    }
};

let getsubcategorycoursescount = async (data) => {
    try {
        var query2;
        if (data.input_type == "catalogue") {
            // query2 = "select count (*) as count from courses where catalogue_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and is_published = 1 and is_active = 1";
            if (data.course_type.length > 0 && data.search_string != "undefined"){
                query2 = "select count (*) as count from courses where catalogue_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name REGEXP '^" + data.search_string + "' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1";
            }
            else if(data.course_type.length > 0){
                query2 = "select count (*) as count from courses where catalogue_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1";
            }
            else if(data.search_string != "undefined"){
                query2 = "select count (*) as count from courses where catalogue_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name REGEXP '^" + data.search_string + "' and is_published = 1 and is_active = 1";
            }
            else{
                query2 = "select count (*) as count from courses where catalogue_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and is_published = 1 and is_active = 1";
            }
        }
        else if (data.input_type == "category") {
            // query2 = "select count (*) as count from courses where category_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and is_published = 1 and is_active = 1";
            if (data.course_type.length > 0 && data.search_string != "undefined"){
                query2 = "select count (*) as count from courses where category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name REGEXP '^" + data.search_string + "' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1";
            }
            else if(data.course_type.length > 0){
                query2 = "select count (*) as count from courses where category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1";
            }
            else if(data.search_string != "undefined"){
                query2 = "select count (*) as count from courses where category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name REGEXP '^" + data.search_string + "' and is_published = 1 and is_active = 1";
            }
            else{
                query2 = "select count (*) as count from courses where category_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and is_published = 1 and is_active = 1";
            }
        }
        else if (data.input_type == "subcategory") {
            // query2 = "select count (*) as count from courses where parent_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and is_published = 1 and is_active = 1";
            if (data.course_type.length > 0 && data.search_string != "undefined"){
                query2 = "select count (*) as count from courses where parent_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name REGEXP '^" + data.search_string + "' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1";
            }
            else if(data.course_type.length > 0){
                query2 = "select count (*) as count from courses where parent_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1";
            }
            else if(data.search_string != "undefined"){
                query2 = "select count (*) as count from courses where parent_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name REGEXP '^" + data.search_string + "' and is_published = 1 and is_active = 1";
            }
            else{
                query2 = "select count (*) as count from courses where parent_sub_category_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and is_published = 1 and is_active = 1";
            }
        }
        else if (data.input_type == "supersubcategory") {
            // query2 = "select count (*) as count from courses where super_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and is_published = 1 and is_active = 1";
            if (data.course_type.length > 0 && data.search_string != "undefined"){
                query2 = "select count (*) as count from courses where super_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name REGEXP '^" + data.search_string + "' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1";
            }
            else if(data.course_type.length > 0){
                query2 = "select count (*) as count from courses where super_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1";
            }
            else if(data.search_string != "undefined"){
                query2 = "select count (*) as count from courses where super_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name REGEXP '^" + data.search_string + "' and is_published = 1 and is_active = 1";
            }
            else{
                query2 = "select count (*) as count from courses where super_sub_category_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and is_published = 1 and is_active = 1";
            }
        }
        query2 = query2.replace(/\\/g,'');
        const rows1 = await query(query2);
        if(rows1.length > 0){
            return rows1[0].count
        }
        else{
            return 0
        }
    }
    catch (err) {
        console.log(err);
    }
};


let allcourses = async (data) => {
    try {
        var postdata = {
            database: 'course',
            model: 'course_group_mapping',
            docType: 0,
            query: { group_id: data.group_id, is_active: true }
        };
        let responsedata = await invoke.makeHttpCall("post", "readData", postdata);
        var course_enrollment = {
            database: 'user',
            model: 'user_course_enrollment',
            docType: 1,
            query: { group_id: data.group_id }
        }
        let enroll_data = await invoke.makeHttpCall("post", "readData", course_enrollment);
        var enrollment_data = enroll_data.data;
        let resultData = {
            data: [],
            total_count: 0
        }
        if (responsedata.data != "") {
            var limit_record = 12;
            // calculation for offset record fetching frporom mysql procedure
            //var offset = ( parseInt(data.pagenumber) - 1 ) * parseInt(limit_record);
            var skip_record = parseInt(data.pagenumber) * parseInt(limit_record);
            var query_to;
            if(data.sort_type == "A-Z"){
                query_to = "select * from courses where catalogue_id rlike '[[:<:]]" + responsedata.data.catalogue_id + "[[:>:]]' and is_published = 1 and is_active = 1 ORDER BY course_name ASC " + "limit " + limit_record + " OFFSET " + skip_record
            }
            else if(data.sort_type == "Z-A"){
                query_to = "select * from courses where catalogue_id rlike '[[:<:]]" + responsedata.data.catalogue_id + "[[:>:]]' and is_published = 1 and is_active = 1 ORDER BY course_name DESC " + "limit " + limit_record + " OFFSET " + skip_record
            }
            else{
                query_to = "select * from courses where catalogue_id rlike '[[:<:]]" + responsedata.data.catalogue_id + "[[:>:]]' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record
            }
            const rows = await query(query_to);
            // const rows = await query("select * from courses where catalogue_id rlike '[[:<:]]" + responsedata.data.catalogue_id + "[[:>:]]' and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record);
            // var response = responsedata.data;
            // var array = [];
            // for (const iteratora of response.category_id) {
                //  const rows = await query("select * from courses where  is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record);  //category_id in ('[" + JSON.stringify(iteratora) + "]') and      
                // const asc = data.sort_type ?data.sort_type : 'A-Z'
                // let obj = {
                //     limit: limit_record,
                //     skip: skip_record,
                //     asc: asc
                // };
                // const rows = await callProcedureFunction(obj);
                //connection.end()
                if (rows.length > 0) {
                    for (const iterator of rows) {
                        var find_course_status = _.filter(enrollment_data,{course_id : iterator.course_id})
                        if(find_course_status.length > 0){
                            find_course_status = find_course_status[find_course_status.length - 1]
                            if(find_course_status.status == true && find_course_status.is_active == true){
                                iterator.enrollment_status = "approved"
                            }
                            else if(find_course_status.status == false && find_course_status.is_active == true){
                                iterator.enrollment_status = "pending"
                            }
                            else if(find_course_status.status == false && find_course_status.is_active == false){
                                iterator.enrollment_status = "rejected"
                            }
                        }
                        else{
                            iterator.enrollment_status = null
                        }
                        iterator.author_details = JSON.parse(iterator.author_details);
                        iterator.course_content_details = JSON.parse(iterator.course_content_details);
                        iterator.parent_sub_category_id = JSON.parse(iterator.parent_sub_category_id);
                        iterator.category_id = JSON.parse(iterator.category_id);
                        iterator.coursepartner_details = JSON.parse(iterator.coursepartner_details);
                        iterator.takeway_details = JSON.parse(iterator.takeway_details);
                        iterator.pre_requisite = JSON.parse(iterator.pre_requisite)
                        iterator.super_sub_category_id = JSON.parse(iterator.super_sub_category_id)
                        iterator.catalogue_id = JSON.parse(iterator.catalogue_id)
                        //iterator.published_on = JSON.parse(iterator.published_on)
                    }
                    // if (array.length == 0) {
                    //     array = rows
                    // }
                    // else {
                    //     array.push.apply(array, rows);
                    // }
                    resultData.data = rows;
                    resultData.total_count = (await query("select count(*) as count from courses where catalogue_id rlike '[[:<:]]" + responsedata.data.catalogue_id + "[[:>:]]' and is_published = 1 and is_active = 1"))[0].count || 0;
                }
            // }
            // return rows
            return resultData;
        }
        else {
            return resultData;
        }
    }
    catch (err) {
        console.log(err);
    }
};

let callProcedureFunction = async (params)=>{
    return new Promise((resolve,reject)=>{
        mySqlPro.invokeAllCourses(params, connection, function(err, data) {
            if (err) {
                reject(err)
            } else {
                resolve(data);
            }
        })
    })
}

let track_course_dtl = async (params) => {
    try {
        var postdata = {
            database: 'course',
            model: 'course_group_mapping',
            url: process.env.DB_URL,
            client: "user_course_mapping",
            docType: 1,
            query: [
                {$match:{user_id:params.user_obj_id}},
                                         {$lookup:{
                                         from: "wishlist",
                                         let: {id: "$user_id"},
                                         pipeline: [{$match:{"is_active" : true,"$expr": { "$eq": [ "$user_id", "$$id" ] }}},{$sort:{created_on:-1}}],
                                         as: "wishlist_dtl"
                                         }},
                                         { $unwind: { path: "$wishlist_dtl", preserveNullAndEmptyArrays: true } },
                                          { $unwind: { path: "$course_id", preserveNullAndEmptyArrays: true } },
                                         { "$group": {"_id": "$_id",
                                          "course_enrolled": { "$addToSet":"$course_id"},
                                          "wishlist_added":{"$addToSet":{
                                                  "course_id" : "$wishlist_dtl.course_id",
                                                   "created_on" : "$wishlist_dtl.created_on"
                                              }},   
                                             }}
                ]
        };
        let responsedata = await invoke.makeHttpCall("post", "aggregate", postdata);
        if (responsedata.data && responsedata && responsedata.data) {
            return  responsedata.data;
        } else {
            return false
        }
    } catch (error) {
        // Sonar qube fix --> error should be returned for response
        return error
        // throw error
    }
};

let coursescreatedbyme = async (data) => { 
    try {
        var limit_record = 12;
        var skip_record = parseInt(data.pagenumber) * parseInt(limit_record);
        let queryVal = "select * from courses where admin_id = " + JSON.stringify(data.admin_id) + " and is_active = 0";
        if(data.searchString) queryVal = queryVal + " and course_name LIKE '%"+data.searchString+"%'";
        queryVal = queryVal + " ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record
        const rows = await query(queryVal);
        // Sonar qube fix --> rows.length >= 0 changed to rows.length > 0
        if (rows.length > 0) {
            for (const iterator of rows) {
                iterator.author_details = JSON.parse(iterator.author_details);
                iterator.course_content_details = JSON.parse(iterator.course_content_details);
                iterator.parent_sub_category_id = JSON.parse(iterator.parent_sub_category_id);
                iterator.category_id = JSON.parse(iterator.category_id);
                iterator.coursepartner_details = JSON.parse(iterator.coursepartner_details);
                iterator.takeway_details = JSON.parse(iterator.takeway_details);
                iterator.pre_requisite = JSON.parse(iterator.pre_requisite)
                iterator.is_published = false
                iterator.super_sub_category_id = JSON.parse(iterator.super_sub_category_id)
                iterator.catalogue_id = JSON.parse(iterator.catalogue_id)
                //iterator.published_on = JSON.parse(iterator.published_on)
            }
            return rows;
        }
        else {
            return [];
        }
    }
    catch (err) {
        console.log(err);
    }
}
let coursespublishedbyme = async (data) => { 
    try {
        var limit_record = 12;
        var skip_record = parseInt(data.pagenumber) * parseInt(limit_record);
        var rows;
        if(data.admin_id == "null" || data.admin_id == "undefined"){
            rows = await query("select * from courses where is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record);
       }
       else{
        rows = await query("select * from courses where admin_id = " + JSON.stringify(data.admin_id) + " and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record);
       }
       // Sonar qube fix --> rows.length >= 0 changed to rows.length > 0
        if (rows.length > 0) {
            for (const iterator of rows) {
                iterator.author_details = JSON.parse(iterator.author_details);
                iterator.course_content_details = JSON.parse(iterator.course_content_details);
                iterator.parent_sub_category_id = JSON.parse(iterator.parent_sub_category_id);
                iterator.category_id = JSON.parse(iterator.category_id);
                iterator.coursepartner_details = JSON.parse(iterator.coursepartner_details);
                iterator.takeway_details = JSON.parse(iterator.takeway_details);
                iterator.pre_requisite = JSON.parse(iterator.pre_requisite)
                iterator.is_published = true
                iterator.super_sub_category_id = JSON.parse(iterator.super_sub_category_id)
                iterator.catalogue_id = JSON.parse(iterator.catalogue_id)
                //iterator.published_on = JSON.parse(iterator.published_on)
            }
            return rows;
        }
        else {
            return [];
        }
    }
    catch (err) {
        console.log(err);
    }
}
let publishcourse = async (data) => {
    try {
        var coursedata = await query("select * from courses where course_id = " + JSON.stringify(data.course_id));


        if (coursedata.length > 0) {
            var postdata = {
                database: 'course',
                model: 'courses',
                docType: 0,
                query: { course_id: data.course_id }
            };
            let responsedata = await invoke.makeHttpCall("post", "readData", postdata);
            // if (coursedata[0].category_id == "[]" || coursedata[0].category_id == "null" || coursedata[0].category_id == "") {
            // var cat_and_subcat = await default_category();
            //     if (cat_and_subcat.category_id) {
            //         data.category_id = JSON.stringify(cat_and_subcat.category_id)
            //         data.sub_category_id = JSON.stringify(cat_and_subcat.sub_category_id)
            //     }
            //     else {
            //         data.category_id = "[]"
            //         data.sub_category_id = "[]"
            //     }
            // }
            // else{
            //     data.category_id = coursedata[0].category_id
            //     data.sub_category_id = coursedata[0].parent_sub_category_id
            // }
            coursedata[0].category_id = JSON.parse(coursedata[0].category_id);
            coursedata[0].parent_sub_category_id = JSON.parse(coursedata[0].parent_sub_category_id);
            coursedata[0].super_sub_category_id = JSON.parse(coursedata[0].super_sub_category_id);
            if (responsedata.data.version == "" || responsedata.data.version == null) {
                coursedata[0].version = 1
                if(responsedata.data.version != ""){
                    responsedata.data.version = 1
                }
            }
            else {
                coursedata[0].version = parseInt(responsedata.data.version) + 1
                if(responsedata.data != ""){
                    responsedata.data.version = parseInt(responsedata.data.version) + 1
                }
            }
            if (data.is_published == true) {
                data.is_published = 1
                var query_a;
                if (data.level == "1") {
                    if (coursedata[0].category_id != "" && coursedata[0].category_id != [] && coursedata[0].category_id != null) {
                        if (coursedata[0].category_id.includes(data.category_id) == false) {
                            coursedata[0].category_id.push(data.category_id);
                            if(responsedata.data != undefined){
                                responsedata.data.category_id.push(data.category_id);
                            }
                            data.category_id = JSON.stringify(coursedata[0].category_id)
                        }
                        else {
                            const filteredItems = coursedata[0].category_id.filter(item => item !== data.category_id);
                            filteredItems.push(data.category_id);
                            coursedata[0].category_id = filteredItems
                            if(responsedata.data != undefined){
                                responsedata.data.category_id = filteredItems;
                            }
                            data.category_id = JSON.stringify(coursedata[0].category_id)
                        }
                    }
                    else {
                        coursedata[0].category_id = [];
                        coursedata[0].category_id.push(data.category_id);
                        if(responsedata.data != ""){
                            responsedata.data.category_id.push(data.category_id);
                        }
                        data.category_id = JSON.stringify(coursedata[0].category_id)
                    }
                    if(responsedata.data != undefined){
                        responsedata.data.is_published = data.is_published;
                        responsedata.data.is_active = true;
                        responsedata.data.updated_at = new Date();
                        responsedata.data.published_on = new Date();
                        responsedata.data.published_by = data.published_by
                        responsedata.data.published_on_date = moment(new Date()).format('YYYY-MM-DD hh:mm:ss');
                    }
                    query_a = "update courses set is_published = " + data.is_published + ", version = " + coursedata[0].version + ", is_active = 1, updated_at = " + JSON.stringify(new Date()) + ", published_by = "+ (JSON.stringify(data.published_by) ? JSON.stringify(data.published_by) : '"admin"') + ", publisher_id = "+ (JSON.stringify(data.publisher_id) ? JSON.stringify(data.publisher_id) : '"admin"') +", published_on = " + JSON.stringify(new Date()) + ",published_on_date = '" + moment(new Date()).format('YYYY-MM-DD hh:mm:ss') + "',category_id = " + JSON.stringify(data.category_id) + " where course_id = " + JSON.stringify(data.course_id) + ";"
                    coursedata[0].is_published = data.is_published
                    coursedata[0].updated_at = new Date()
                    coursedata[0].published_on = new Date()
                    coursedata[0].published_by = data.published_by
                    coursedata[0].published_on_date = moment(new Date()).format('YYYY-MM-DD hh:mm:ss')
                    // Sonar qube fix --> registration_responseEls is defined but not used
                    // var registration_responseEls = 
                    await elsService.courseRestructure(coursedata[0],'courses','courses',data);
                }
                else if (data.level == "2") {
                    if (coursedata[0].category_id != "" && coursedata[0].category_id != [] && coursedata[0].category_id != null) {
                        if (coursedata[0].category_id.includes(data.category_id) == false) {
                            coursedata[0].category_id.push(data.category_id);
                            if(responsedata.data != ""){
                                responsedata.data.category_id.push(data.category_id);
                            }
                            data.category_id = JSON.stringify(coursedata[0].category_id)
                        }
                        else {
                            const filteredItems = coursedata[0].category_id.filter(item => item !== data.category_id);
                            filteredItems.push(data.category_id);
                            coursedata[0].category_id = filteredItems
                            if(responsedata.data != undefined){
                                responsedata.data.category_id = filteredItems;
                            }
                            data.category_id = JSON.stringify(coursedata[0].category_id)
                        }
                    }
                    else {
                        coursedata[0].category_id = [];
                        coursedata[0].category_id.push(data.category_id);
                        if(responsedata.data != ""){
                            responsedata.data.category_id.push(data.category_id);
                        }
                        data.category_id = JSON.stringify(coursedata[0].category_id)
                    }
                    if (coursedata[0].parent_sub_category_id != "" && coursedata[0].parent_sub_category_id != [] && coursedata[0].parent_sub_category_id != null) {
                        if (coursedata[0].parent_sub_category_id.includes(data.sub_category_id) == false) {
                            coursedata[0].parent_sub_category_id.push(data.sub_category_id);
                            if(responsedata.data != ""){
                                responsedata.data.parent_sub_category_id.push(data.sub_category_id);
                            }
                            data.sub_category_id = JSON.stringify(coursedata[0].parent_sub_category_id)
                        }
                        else {
                            const filteredItems = coursedata[0].parent_sub_category_id.filter(item => item !== data.sub_category_id);
                            filteredItems.push(data.sub_category_id);
                            coursedata[0].sub_category_id = filteredItems
                            if(responsedata.data != ""){
                                responsedata.data.parent_sub_category_id = filteredItems;
                            }
                            data.sub_category_id = JSON.stringify(coursedata[0].parent_sub_category_id)
                        }
                    }
                    else {
                        coursedata[0].parent_sub_category_id = [];
                        coursedata[0].parent_sub_category_id.push(data.sub_category_id);
                        if(responsedata.data != undefined){
                            responsedata.data.parent_sub_category_id.push(data.sub_category_id);
                        }
                        data.sub_category_id = JSON.stringify(coursedata[0].parent_sub_category_id)
                    }
                    if(responsedata.data != undefined){
                        responsedata.data.is_published = data.is_published;
                        responsedata.data.is_active = true;
                        responsedata.data.updated_at = new Date();
                        responsedata.data.published_on = new Date();
                        responsedata.data.published_by = data.published_by
                        responsedata.data.published_on_date = moment(new Date()).format('YYYY-MM-DD hh:mm:ss');
                    }
                    query_a = "update courses set is_published = " + data.is_published + ", version = " + coursedata[0].version + ", is_active = 1, updated_at = " + JSON.stringify(new Date()) + ", published_by = "+ (JSON.stringify(data.published_by) ? JSON.stringify(data.published_by) : '"admin"') + ", publisher_id = "+ (JSON.stringify(data.publisher_id) ? JSON.stringify(data.publisher_id) : '"admin"') +", published_on =" + JSON.stringify(new Date()) + ",published_on_date = '" + moment(new Date()).format('YYYY-MM-DD hh:mm:ss') + "',category_id = " + JSON.stringify(data.category_id) + ",parent_sub_category_id = " + JSON.stringify(data.sub_category_id) + " where course_id = " + JSON.stringify(data.course_id) + ";"
                    coursedata[0].is_published = data.is_published
                    coursedata[0].updated_at = new Date()
                    coursedata[0].published_on = new Date()
                    coursedata[0].published_by = data.published_by
                    coursedata[0].published_on_date = moment(new Date()).format('YYYY-MM-DD hh:mm:ss')
                    // Sonar qube fix --> registration_responseEls is defined but not used
                    // var registration_responseEls = 
                    await elsService.courseRestructure(coursedata[0],'courses','courses',data);
                }
                else if (data.level == "3") {
                    if (coursedata[0].category_id != "" && coursedata[0].category_id != [] && coursedata[0].category_id != null) {
                        if (coursedata[0].category_id.includes(data.category_id) == false) {
                            coursedata[0].category_id.push(data.category_id);
                            if(responsedata.data != undefined){
                                responsedata.data.category_id.push(data.category_id);
                            }
                            data.category_id = JSON.stringify(coursedata[0].category_id)
                        }
                        else {
                            const filteredItems = coursedata[0].category_id.filter(item => item !== data.category_id);
                            filteredItems.push(data.category_id);
                            coursedata[0].category_id = filteredItems
                            if(responsedata.data != undefined){
                                responsedata.data.category_id = filteredItems;
                            }
                            data.category_id = JSON.stringify(coursedata[0].category_id)
                        }
                    }
                    else {
                        coursedata[0].category_id = [];
                        coursedata[0].category_id.push(data.category_id);
                        if(responsedata.data != undefined){
                            responsedata.data.category_id.push(data.category_id);
                        }
                        data.category_id = JSON.stringify(coursedata[0].category_id)
                    }
                    if (coursedata[0].parent_sub_category_id != "" && coursedata[0].parent_sub_category_id != [] && coursedata[0].parent_sub_category_id != null) {
                        if (coursedata[0].parent_sub_category_id.includes(data.sub_category_id) == false) {
                            coursedata[0].parent_sub_category_id.push(data.sub_category_id);
                            if(responsedata.data != undefined){
                                responsedata.data.parent_sub_category_id.push(data.sub_category_id);
                            }
                            data.sub_category_id = JSON.stringify(coursedata[0].parent_sub_category_id)
                        }
                        else {
                            const filteredItems = coursedata[0].parent_sub_category_id.filter(item => item !== data.sub_category_id);
                            filteredItems.push(data.sub_category_id);
                            coursedata[0].sub_category_id = filteredItems
                            if(responsedata.data != undefined){
                                responsedata.data.parent_sub_category_id = filteredItems;
                            }
                            data.sub_category_id = JSON.stringify(coursedata[0].parent_sub_category_id)
                        }
                    }
                    else {
                        coursedata[0].parent_sub_category_id = [];
                        coursedata[0].parent_sub_category_id.push(data.sub_category_id);
                        if(responsedata.data != undefined){
                            responsedata.data.parent_sub_category_id.push(data.sub_category_id);
                        }
                        data.sub_category_id = JSON.stringify(coursedata[0].parent_sub_category_id)
                    }
                    if (coursedata[0].super_sub_category_id != "" && coursedata[0].super_sub_category_id != [] && coursedata[0].super_sub_category_id != null) {
                        if (coursedata[0].super_sub_category_id.includes(data.super_sub_category_id) == false) {
                            coursedata[0].super_sub_category_id.push(data.super_sub_category_id);
                            if(responsedata.data != undefined){
                                responsedata.data.super_sub_category_id.push(data.super_sub_category_id);
                            }
                            data.super_sub_category_id = JSON.stringify(coursedata[0].super_sub_category_id)
                        }
                        else {
                            const filteredItems = coursedata[0].super_sub_category_id.filter(item => item !== data.super_sub_category_id);
                            filteredItems.push(data.super_sub_category_id);
                            coursedata[0].super_sub_category_id = filteredItems
                            if(responsedata.data != undefined){
                                responsedata.data.super_sub_category_id = filteredItems;
                            }
                            data.super_sub_category_id = JSON.stringify(coursedata[0].super_sub_category_id)
                        }
                    }
                    else {
                        coursedata[0].super_sub_category_id = [];
                        coursedata[0].super_sub_category_id.push(data.super_sub_category_id);
                        if(responsedata.data != undefined){
                            responsedata.data.super_sub_category_id.push(data.super_sub_category_id);
                        }
                        data.super_sub_category_id = JSON.stringify(coursedata[0].super_sub_category_id)
                    }
                    if(responsedata.data != undefined){
                        responsedata.data.is_published = data.is_published;
                        responsedata.data.is_active = true;
                        responsedata.data.updated_at = new Date();
                        responsedata.data.published_on = new Date();
                        responsedata.data.published_by = data.published_by
                        responsedata.data.published_on_date = moment(new Date()).format('YYYY-MM-DD hh:mm:ss');
                    }
                    query_a = "update courses set is_published = " + data.is_published + ", version = " + coursedata[0].version + ", is_active = 1, updated_at = " + JSON.stringify(new Date()) + ", published_by = "+ (JSON.stringify(data.published_by) ? JSON.stringify(data.published_by) : '"admin"') + ", publisher_id = "+ (JSON.stringify(data.publisher_id) ? JSON.stringify(data.publisher_id) : '"admin"') +", published_on = " + JSON.stringify(new Date()) + ",published_on_date = '" + moment(new Date()).format('YYYY-MM-DD hh:mm:ss') + "',category_id = " + JSON.stringify(data.category_id) + ",parent_sub_category_id = " + JSON.stringify(data.sub_category_id) + ",super_sub_category_id = " + JSON.stringify(data.super_sub_category_id) + " where course_id = " + JSON.stringify(data.course_id) + ";"
                    coursedata[0].is_published = data.is_published
                    coursedata[0].updated_at = new Date()
                    coursedata[0].published_on = new Date()
                    coursedata[0].published_by = data.published_by
                    coursedata[0].published_on_date = moment(new Date()).format('YYYY-MM-DD hh:mm:ss')
                    // Sonar qube fix --> registration_responseEls is defined but not used
                    // var registration_responseEls = 
                    await elsService.courseRestructure(coursedata[0],'courses','courses',data);
                }
            }
            else if (data.is_published == false) {
                data.is_published = 0
                query_a = "update courses set is_published = " + data.is_published + ", is_active = 0, updated_at = " + JSON.stringify(new Date())+ " where course_id = " + JSON.stringify(data.course_id) + ";"
                coursedata[0].is_published = data.is_published
                coursedata[0].updated_at = new Date()
                coursedata[0].published_on = new Date()
                coursedata[0].published_by = data.published_by
                coursedata[0].published_on_date = moment(new Date()).format('YYYY-MM-DD hh:mm:ss')
                if(responsedata.data != undefined){
                    responsedata.data.is_published = false;
                    responsedata.data.is_active = false;
                    responsedata.data.updated_at = new Date();
                    responsedata.data.published_on = new Date();
                    responsedata.data.published_by = data.published_by
                    responsedata.data.published_on_date = moment(new Date()).format('YYYY-MM-DD hh:mm:ss');
                }
                // Sonar qube fix --> registration_responseEls is defined but not used
                // var registration_responseEls = 
                await elsService.courseRestructure(coursedata[0],'courses','courses',data);
            }
            const rows = await query(query_a);
            var update_data = {
                database: 'course',
                model: 'courses',
                docType: 1,
                query: {
                    "filter": { "course_id": responsedata.data.course_id },
                    "update": responsedata.data
                }
            };
            let updatecourse = await invoke.makeHttpCall("post", "insert", update_data);
            // let parent_sub_category_id_val = updatecourse.data.parent_sub_category_id.pop();
            // let super_sub_category_id_val = updatecourse.data.super_sub_category_id.pop();
            // let WEBPORTAL_JSONDATA = {
            //     "course_name": updatecourse.data.course_name,
            //     "course_description": updatecourse.data.course_description,
            //     "rating": updatecourse.data.rating,
            //     "course_language": updatecourse.data.course_language,
            //     "parent_sub_category_id": parent_sub_category_id_val,
            //     "super_sub_category_id": super_sub_category_id_val,
            //     "course_id": updatecourse.data.course_id,
            //     "author_details": updatecourse.data.author_details,
            //     "course_img_url": updatecourse.data.course_img_url,
            //     "price": updatecourse.data.price
            // }
            // let senddata = await sendpublisheddata(WEBPORTAL_JSONDATA);
            var result;
            if (rows.affectedRows != undefined) {
                result = true
            }
            else {
                result = false
            }
            return result
        }
        else {
            return false
        }
    }
    catch (err) {
        console.log(err);
    }
}

// let sendpublisheddata = async (data) => {
//     try {
//         let DRUPAL_URL = 'http://13.84.132.120/portal/web/api/create_products';
//         const response = await fetch(DRUPAL_URL, {
//             method: 'POST',
//             body: JSON.stringify(data),
//             headers: {
//                 "content-type": "application/json"
//             }
//         });
//         const value = await response.json();
//                return value

//     } catch (err) {
//         console.log(err);
//     }

// }
let draftcourse = async (data) => { 
    try {
        var limit_record = 12;
        var skip_record = parseInt(data.pagenumber) * parseInt(limit_record);
        var rows;
        let queryVal;
        if(data.admin_id == "null" || data.admin_id == "undefined"){
            queryVal = "select * from courses where is_active = 0 "
            if(data.searchString) queryVal = queryVal + " and course_name LIKE '%" + data.searchString + "%'";
            rows = await query( queryVal + " ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record);
        }
        else{
            queryVal = "select * from courses where admin_id = " + JSON.stringify(data.admin_id) + " and is_active = 0 ";
            if(data.searchString) queryVal = queryVal + " and course_name LIKE '%" + data.searchString + "%'";
            rows = await query(queryVal + " ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record);
        }
        // Sonar qube fix --> rows.length >= 0 changed to rows.length > 0
        if (rows.length > 0) {
            for (const iterator of rows) {
                iterator.author_details = JSON.parse(iterator.author_details);
                iterator.course_content_details = JSON.parse(iterator.course_content_details);
                iterator.parent_sub_category_id = JSON.parse(iterator.parent_sub_category_id);
                iterator.category_id = JSON.parse(iterator.category_id);
                iterator.coursepartner_details = JSON.parse(iterator.coursepartner_details);
                iterator.pre_requisite = JSON.parse(iterator.pre_requisite)
                iterator.takeway_details = JSON.parse(iterator.takeway_details);
                iterator.super_sub_category_id = JSON.parse(iterator.super_sub_category_id)
                iterator.catalogue_id = JSON.parse(iterator.catalogue_id)
                //iterator.published_on = JSON.parse(iterator.published_on)
                if(iterator.is_published == 1){
                    iterator.is_published = true
                }
                else{
                    iterator.is_published = false
                }
                iterator.is_active = false
            }
            return rows;
        }
        else {
            return [];
        }
    }
    catch (err) {
        console.log(err);
    }
};
let coursescreatedbymecount = async (data) => { 
    try {
        let queryVal = "select count(*) as count from courses where admin_id = " + JSON.stringify(data.admin_id) + " and is_active = 0";
        if(data.searchString) queryVal = queryVal + " and course_name LIKE '%"+data.searchString+"%'";
        const rows = await query(queryVal);

            return rows[0].count;
    }
    catch (err) {
        console.log(err);
    }
}
let coursespublishedbymecount = async (data) => { 
    try {
        // Sonar qube fix --> rows datatype is not defined
        var rows;
        if(data.admin_id == "null" || data.admin_id == "undefined"){
            rows = await query("select count(*) as count from courses where is_published = 1 and is_active = 1");
       }
       else{
        rows = await query("select count(*) as count from courses where admin_id = " + JSON.stringify(data.admin_id) + " and is_published = 1 and is_active = 1");
       }
       return rows[0].count;
    }
    catch (err) {
        console.log(err);
    }
}
let draftcoursecount = async (data) => { 
    try {
        // Sonar qube fix --> rows datatype is not defined
        let queryVal; var rows;
        if(data.admin_id == "null" || data.admin_id == "undefined"){
            queryVal = "select count(*) as count from courses where is_active = 0 "
            if(data.searchString) queryVal = queryVal + " and course_name LIKE '%" + data.searchString + "%'";
            rows = await query(queryVal);
        }
        else{
            queryVal = "select count(*) as count from courses where admin_id = " + JSON.stringify(data.admin_id) + " and is_active = 0 ";
            if(data.searchString) queryVal = queryVal + " and course_name LIKE '%" + data.searchString + "%'";
            rows = await query(queryVal);
        }
       return rows[0].count;
    }
    catch (err) {
        console.log(err);
    }
}

let default_category = async () => {
    try {
        var sub_category_arr = [];
        var readdata = {
            database: 'course',
            model: 'course_group_mapping',
            docType: 0,
            query: { group_id: "1" }
        };
        let res_data = await invoke.makeHttpCall("post", "readData", readdata);
        // Sonar qube fix --> response declared globally
        var response;
        if (res_data.data != "") {
            var category_data = res_data.data.category_id;
            var get_subcategory = {
                database: 'course',
                model: 'course_sub_category',
                docType: 1,
                query: [{ $match: { parent_category_id: { $in: category_data } } }, { $project: { "sub_category_id": 1 } }]
            }
            let resp_data = await invoke.makeHttpCall("post", "aggregateData", get_subcategory);
            if (resp_data.data.length > 0) {
                var sub_category_data = resp_data.data
                for (const iterator of sub_category_data) {
                    sub_category_arr.push(iterator.sub_category_id);
                }
            }
            response = {
                category_id: category_data,
                sub_category_id: sub_category_arr
            }
            return response
        }
        else {
            response = {
                category_id: [],
                sub_category_id: []
            }
            return response
        }
    }
    catch (err) {
        console.log(err);
    }
}

let getcategoryadmin = async (data) => {
    try {
        var category_arr = [];
        var resp_arr = [];
        var limit_record = 20;
        var skip_record = parseInt(data.pagenumber) * parseInt(limit_record);
        let array;
        if(data.searchString!='undefined'){
            array = [{ $match: { "is_active": true ,'category_name': { $regex:  data.searchString, $options: 'i'} }}, { "$sort": { "_id": -1 } },
             { "$skip": skip_record }, { "$limit": limit_record }]
        }else{
            array = [{ $match: { "is_active": true } }, { "$sort": { "_id": -1 } }, 
            { "$skip": skip_record }, { "$limit": limit_record }]
        }
        var post_data = {
            database: 'course',
            model: 'course_category',
            docType: 1,
            query: array
        };
        let dataa = await invoke.makeHttpCall("post", "aggregateData", post_data);
        if (dataa.data.length > 0) {
            for (const iterator of dataa.data) {
                category_arr.push(iterator.category_id)
            }
            var check_course_count = {
                database: 'course',
                model: 'category_course_count',
                docType: 1,
                query: [{$match:{ input_id: {$in : category_arr} } }]
            }
            let resp_data = await invoke.makeHttpCall("post", "aggregateData", check_course_count);
            var count_data = resp_data.data;
            for (const iteratora of dataa.data) {
                var check_count = _.find(count_data, { input_id: iteratora.category_id })
                if (check_count != undefined) {
                    iteratora.course_count = check_count.course_count
                }
                else {
                    iteratora.course_count = 0
                }   
            }
            var get_child_data = {
                database: 'course',
                model: 'course_sub_category',
                docType: 1,
                query: { is_active: true }
            };
            let res_data = await invoke.makeHttpCall("post", "readData", get_child_data);
            if (res_data.data.length > 0) {
                // Sonar qube fix --> check_child is defined but not used
                // var check_child = 
                await asyncLoop(dataa.data, async function (iterator, callback) {
                    var category_data = iterator;
                    var sub_category_data = res_data.data;
                    var check_parent = _.find(sub_category_data, { parent_category_id: [category_data.category_id] })
                    if (check_parent == undefined) {
                        category_data.is_child = false
                    }
                    else {
                        category_data.is_child = true
                    }
                    resp_arr.push(category_data);
                    callback();
                }, async function (err) {
                    if (err) {
                        return err;
                    } else {
                        return resp_arr
                    }
                })
                if (resp_arr.length > 0) {
                    return resp_arr
                }
                else {
                    return [];
                }
            } else {
                return [];
            }
        }
        else {
            return [];
        }
    }
    catch (err) {
        return {success: false, message : err}
    }
};

// gets all level 1 category list
let getCategoryList = async () => {
    try {
        var post_data = {
            database: 'course',
            model: 'course_category',
            docType: 1,
            query: [
                { $match: { "is_active": true} },
                {$project:{created_on:0,updated_on:0,created_by:0,is_active:0}}
            ]
        };
        let dataa = await invoke.makeHttpCall("post", "aggregateData", post_data);
        return dataa.data
    }
    catch (err) {
        console.log(err);
    }
};

// gets all level 2 category list
let getSubCategoryList = async () => {
    try {
        var post_data = {
            database: 'course',
            model: 'course_sub_category',
            docType: 1,
            query: [
                { $match: { "is_active": true } },
                {$project:{created_on:0,updated_on:0,created_by:0,is_active:0}}
            ]
        };
        let dataa = await invoke.makeHttpCall("post", "aggregateData", post_data);
        return dataa.data
    }
    catch (err) {
        console.log(err);
    }
};

// gets all level 3 category list
let getSuperSubCategoryList = async () => {
    try {
        var postdata = {
            database: 'course',
            model: 'course_super_sub_category',
            docType: 1,
            query: [
                { $match: { "is_active": true } },
                {$project:{created_on:0,updated_on:0,created_by:0,is_active:0}}
            ]
        }
        let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
        return responsedata.data;
    }
    catch (err) {
        console.log(err);
    }
};
let courseCreationInES=async(params)=>{
    try {
        // params.author_details = JSON.parse(params.author_details);
        // params.pre_requisite = JSON.parse(params.pre_requisite);
        // params.course_content_details = JSON.parse(params.course_content_details);
        // params.parent_sub_category_id = JSON.parse(params.parent_sub_category_id);
        // params.category_id = JSON.parse(params.category_id);
        // params.super_sub_category_id = JSON.parse(params.super_sub_category_id)
        // params.coursepartner_details = JSON.parse(params.coursepartner_details);
        // params.takeway_details = JSON.parse(params.takeway_details);
        let responsedata = await invoke.elasticCall("post", "indexing", params); 
        // Sonar qube fix --> if and else gives the same response
        if(responsedata.data.success&&responsedata){ 
            return responsedata.data; 
        }else{ 
            return responsedata; 
        }
        
    } catch (error) { 
        return {success:false,message:error} 
    }
}
let courseUpdationInES=async(params)=>{
    try {
        // params.author_details = JSON.parse(params.author_details);
        // params.pre_requisite = JSON.parse(params.pre_requisite);
        // params.course_content_details = JSON.parse(params.course_content_details);
        // params.parent_sub_category_id = JSON.parse(params.parent_sub_category_id);
        // params.category_id = JSON.parse(params.category_id);
        // params.super_sub_category_id = JSON.parse(params.super_sub_category_id)
        // params.coursepartner_details = JSON.parse(params.coursepartner_details);
        // params.takeway_details = JSON.parse(params.takeway_details);
        let responsedata = await invoke.elasticCall("post", "indexing", params); 
        // Sonar qube fix --> if and else gives the same response
        if(responsedata.data.success&&responsedata){ 
            return responsedata.data; 
        }else{ 
            return responsedata; 
        }
        
    } catch (error) { 
        return {success:false,message:error} 
    }
}
let update_course_count = async (data) => {
    try {
        var inputid = [];
        if (data.level == "1") {
            inputid.push(data.category_id)
        }
        else if (data.level == "2") {
            inputid.push(data.category_id)
            inputid.push(data.sub_category_id)
        }
        else if (data.level == "3") {
            inputid.push(data.category_id)
            inputid.push(data.sub_category_id)
            inputid.push(data.super_sub_category_id)
        }
        for (const iteratora of inputid) {
            var postdata = {
                database: 'course',
                model: 'category_course_count',
                docType: 1,
                query: [{ $match: { input_id: { $in: [iteratora] } } }]
            }
            let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
            if (responsedata.data.length == 0) {
                var data_to_insert = {
                    input_id: iteratora,
                    course_id: [data.course_id],
                    course_count: 1,
                    created_on: new Date(),
                    updated_on: new Date(),
                    is_active: true
                }
                var insert_data = {
                    database: 'course',
                    model: 'category_course_count',
                    docType: 0,
                    query: data_to_insert
                }
                // Sonar qube fix --> insertdata is defined but not used
                // let insertdata = 
                await invoke.makeHttpCall("post", "insert", insert_data);
            }
            else {
                for (const iterator of responsedata.data) {
                    if (iterator.course_id.includes(data.course_id) == false) {
                        iterator.course_count = iterator.course_count + 1
                        iterator.course_id.push(data.course_id);
                        var post_dataa = {
                            database: 'course',
                            model: 'category_course_count',
                            docType: 1,
                            query: {
                                "filter": { "input_id": iterator.input_id },
                                "update": { course_id: iterator.course_id, course_count: iterator.course_count, updated_on : new Date() }
                            }
                        }
                        // Sonar qube fix --> responseadata is defined but not used
                        // let responseadata = 
                        await invoke.makeHttpCall("post", "insert", post_dataa);
                    }
                }
            }
        }
    } catch (error) {
        console.log(error);
    }
}

let getAllCourses = async (params) => {
    try {
        var postdata = {
            database: 'course',
            model: 'batch_details',
            docType: 1,
            query: [
                { $match: {"batchid": params.batchid }},
                { $unwind: "$course_details" },
                // { $match: {"batchid": params.batchid }},
                { $group: { _id: '$course_details.id' } },
                {
                    $group: {
                        _id: '',
                        "courseIds": {
                            "$push":
                                "$_id"
                        }
                    }
                },
                { $project: { _id: 0, courseIds: 1 } }]
        };
        let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
        if (responsedata && responsedata.data && responsedata.data[0].courseIds) {
            const rows = await query("select course_id,course_name from courses where course_id in (" +
                JSON.stringify(responsedata.data[0].courseIds).replace(/\[|\]/g, '') + ")");
            if (rows) {
                return { success: true, message: rows }
            } else {
                return { success: false }
            }
        } else {
            return { success: false }
        }
    }catch(error){
        console.log(error);
    }
}

let getallfreecourses = async (data) => { 
    try {
        var limit_record = 10;
        var skip_record = parseInt(data.pagenumber) * parseInt(limit_record);
        const rows = await query("select * from courses where course_type = " + JSON.stringify(data.course_type) +" and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record);
        // Sonar qube fix --> rows.length >= 0 changed to rows.length > 0
        if (rows.length > 0) {
            for (const iterator of rows) {
                iterator.author_details = JSON.parse(iterator.author_details);
                iterator.course_content_details = JSON.parse(iterator.course_content_details);
                iterator.parent_sub_category_id = JSON.parse(iterator.parent_sub_category_id);
                iterator.category_id = JSON.parse(iterator.category_id);
                iterator.coursepartner_details = JSON.parse(iterator.coursepartner_details);
                iterator.takeway_details = JSON.parse(iterator.takeway_details);
                iterator.pre_requisite = JSON.parse(iterator.pre_requisite)
                iterator.is_published = true
                iterator.is_active = true
                iterator.super_sub_category_id = JSON.parse(iterator.super_sub_category_id)
                iterator.catalogue_id = JSON.parse(iterator.catalogue_id)
                //iterator.published_on = JSON.parse(iterator.published_on)
            }
            return rows;
        }
        else {
            return [];
        }
    }
    catch (err) {
        console.log(err);
    }
}

let getallfreecoursescount = async (data) => { 
    try {
        const rows = await query("select count (*) as count from courses where course_type = " + JSON.stringify(data.course_type) +" and is_published = 1 and is_active = 1");
        if (rows.length > 0) {
            return rows[0].count;
        }
        else {
            return 0;
        }
    }
    catch (err) {
        console.log(err);
    }
}

let getcoursesbytype = async (data) => { 
    try {
        var limit_record = 10;
        var skip_record = parseInt(data.pagenumber) * parseInt(limit_record);
        const rows = await query("select * from courses where course_type = "+ JSON.stringify(data.course_type) +" and is_published = 1 and is_active = 1 ORDER BY UNIX_TIMESTAMP(created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record);
        // Sonar qube fix --> rows.length >= 0 changed to rows.length > 0
        if (rows.length > 0) {
            for (const iterator of rows) {
                iterator.author_details = JSON.parse(iterator.author_details);
                iterator.course_content_details = JSON.parse(iterator.course_content_details);
                iterator.parent_sub_category_id = JSON.parse(iterator.parent_sub_category_id);
                iterator.category_id = JSON.parse(iterator.category_id);
                iterator.coursepartner_details = JSON.parse(iterator.coursepartner_details);
                iterator.takeway_details = JSON.parse(iterator.takeway_details);
                iterator.pre_requisite = JSON.parse(iterator.pre_requisite)
                iterator.is_published = true
                iterator.is_active = true
                iterator.super_sub_category_id = JSON.parse(iterator.super_sub_category_id)
                iterator.catalogue_id = JSON.parse(iterator.catalogue_id)
                //iterator.published_on = JSON.parse(iterator.published_on)
            }
            return rows;
        }
        else {
            return [];
        }
    }
    catch (err) {
        console.log(err);
    }
}

let getcoursesbytypecount = async (data) => { 
    try {
        const rows = await query("select count (*) as count from courses where course_type = "+ JSON.stringify(data.course_type) +" and is_published = 1 and is_active = 1");
        if (rows.length > 0) {
            return rows[0].count;
        }
        else {
            return 0;
        }
    }
    catch (err) {
        console.log(err);
    }
}
let admin_course_search = async (data) => { 
    try {
        var limit_record = 12;
        var orderby;
        if(data.sort == 1){
            orderby = "asc";
        }else{
            orderby = "desc"
        }
        var skip_record = parseInt(data.pagenumber) * parseInt(limit_record);
    if(data.searh_type == "published" && data.userid == "undefined"){
        let queryVal = "select * from courses where is_published = 1 and is_active = 1 and course_name LIKE '%"+data.search_string+"%'"
        + "ORDER BY UNIX_TIMESTAMP(created_at)"+ orderby + " limit " + limit_record + " OFFSET " + skip_record;
        const rows = await query(queryVal);        
        if (rows.length > 0) {
            for (const iterator of rows) {
                iterator.author_details = JSON.parse(iterator.author_details);
                iterator.course_content_details = JSON.parse(iterator.course_content_details);
                iterator.parent_sub_category_id = JSON.parse(iterator.parent_sub_category_id);
                iterator.category_id = JSON.parse(iterator.category_id);
                iterator.coursepartner_details = JSON.parse(iterator.coursepartner_details);
                iterator.takeway_details = JSON.parse(iterator.takeway_details);
                iterator.pre_requisite = JSON.parse(iterator.pre_requisite)
                iterator.super_sub_category_id = JSON.parse(iterator.super_sub_category_id)
                iterator.catalogue_id = JSON.parse(iterator.catalogue_id)
                if(iterator.is_published == 1 && iterator.is_active == 1){
                    iterator.search_is_published=true 
                }else if(iterator.is_active == 0){
                    iterator.search_is_draft=true
                }
            }
            for (const iterator1 of rows) {
                if(iterator1.admin_id == data.userid && iterator1.is_active == 0){
                    iterator1.search_is_created_by_me=true 
                }
            }
            return rows;
        }
        else {
            return [];
        }
    }else if(data.searh_type == "created" && data.userid == "undefined"){
        let queryVal = "select * from courses where is_active = 0 and course_name LIKE '%"+data.search_string+"%'"
        + "ORDER BY UNIX_TIMESTAMP(created_at)"+ orderby + " limit " + limit_record + " OFFSET " + skip_record;
        const rows = await query(queryVal);        
        if (rows.length > 0) {
            for (const iterator of rows) {
                iterator.author_details = JSON.parse(iterator.author_details);
                iterator.course_content_details = JSON.parse(iterator.course_content_details);
                iterator.parent_sub_category_id = JSON.parse(iterator.parent_sub_category_id);
                iterator.category_id = JSON.parse(iterator.category_id);
                iterator.coursepartner_details = JSON.parse(iterator.coursepartner_details);
                iterator.takeway_details = JSON.parse(iterator.takeway_details);
                iterator.pre_requisite = JSON.parse(iterator.pre_requisite)
                iterator.super_sub_category_id = JSON.parse(iterator.super_sub_category_id)
                iterator.catalogue_id = JSON.parse(iterator.catalogue_id)
                if(iterator.is_published == 1 && iterator.is_active == 1){
                    iterator.search_is_published=true 
                }else if(iterator.is_active == 0){
                    iterator.search_is_draft=true
                }
            }
            for (const iterator1 of rows) {
                if(iterator1.admin_id == data.userid && iterator1.is_active == 0){
                    iterator1.search_is_created_by_me=true 
                }
            }
            return rows;
        }
        else {
            return [];
        }
    }else if(data.searh_type == "draft" && data.userid == "undefined"){
        let queryVal = "select * from courses where course_name LIKE '%"+data.search_string+"%'"+ " and is_active = 0 "
        + "ORDER BY UNIX_TIMESTAMP(created_at)"+ orderby + " limit " + limit_record + " OFFSET " + skip_record;
        const rows = await query(queryVal);        
        if (rows.length > 0) {
            for (const iterator of rows) {
                iterator.author_details = JSON.parse(iterator.author_details);
                iterator.course_content_details = JSON.parse(iterator.course_content_details);
                iterator.parent_sub_category_id = JSON.parse(iterator.parent_sub_category_id);
                iterator.category_id = JSON.parse(iterator.category_id);
                iterator.coursepartner_details = JSON.parse(iterator.coursepartner_details);
                iterator.takeway_details = JSON.parse(iterator.takeway_details);
                iterator.pre_requisite = JSON.parse(iterator.pre_requisite)
                iterator.super_sub_category_id = JSON.parse(iterator.super_sub_category_id)
                iterator.catalogue_id = JSON.parse(iterator.catalogue_id)
                if(iterator.is_published == 1 && iterator.is_active == 1){
                    iterator.search_is_published=true 
                }else if(iterator.is_active == 0){
                    iterator.search_is_draft=true
                }
            }
            for (const iterator1 of rows) {
                if(iterator1.admin_id == data.userid && iterator1.is_active == 0){
                    iterator1.search_is_created_by_me=true 
                }
            }
            return rows;
        }
        else {
            return [];
        }
    }else if(data.searh_type == "published" && data.userid != "undefined"){
        let queryVal = "select * from courses where admin_id = " + JSON.stringify(data.userid) + "and course_name LIKE '%"+data.search_string+"%'"+ " and is_published = 1 and is_active = 1 "+
         "ORDER BY UNIX_TIMESTAMP(created_at)"+ orderby + " limit " + limit_record + " OFFSET " + skip_record;
        const rows = await query(queryVal);        
        if (rows.length > 0) {
            for (const iterator of rows) {
                iterator.author_details = JSON.parse(iterator.author_details);
                iterator.course_content_details = JSON.parse(iterator.course_content_details);
                iterator.parent_sub_category_id = JSON.parse(iterator.parent_sub_category_id);
                iterator.category_id = JSON.parse(iterator.category_id);
                iterator.coursepartner_details = JSON.parse(iterator.coursepartner_details);
                iterator.takeway_details = JSON.parse(iterator.takeway_details);
                iterator.pre_requisite = JSON.parse(iterator.pre_requisite)
                iterator.super_sub_category_id = JSON.parse(iterator.super_sub_category_id)
                iterator.catalogue_id = JSON.parse(iterator.catalogue_id)
                if(iterator.is_published == 1 && iterator.is_active == 1){
                    iterator.search_is_published=true 
                }else if(iterator.is_active == 0){
                    iterator.search_is_draft=true
                }
            }
            for (const iterator1 of rows) {
                if(iterator1.admin_id == data.userid && iterator1.is_active == 0){
                    iterator1.search_is_created_by_me=true 
                }
            }
            return rows;
        }
        else {
            return [];
        }
    }else if(data.searh_type == "created" && data.userid != "undefined"){
        let queryVal = "select * from courses where admin_id = " + JSON.stringify(data.userid) + "and course_name LIKE '%"+data.search_string+"%'"+ " and is_active = 0 "+
         "ORDER BY UNIX_TIMESTAMP(created_at)"+ orderby + " limit " + limit_record + " OFFSET " + skip_record;
        const rows = await query(queryVal);        
        if (rows.length > 0) {
            for (const iterator of rows) {
                iterator.author_details = JSON.parse(iterator.author_details);
                iterator.course_content_details = JSON.parse(iterator.course_content_details);
                iterator.parent_sub_category_id = JSON.parse(iterator.parent_sub_category_id);
                iterator.category_id = JSON.parse(iterator.category_id);
                iterator.coursepartner_details = JSON.parse(iterator.coursepartner_details);
                iterator.takeway_details = JSON.parse(iterator.takeway_details);
                iterator.pre_requisite = JSON.parse(iterator.pre_requisite)
                iterator.super_sub_category_id = JSON.parse(iterator.super_sub_category_id)
                iterator.catalogue_id = JSON.parse(iterator.catalogue_id)
                if(iterator.is_published == 1 && iterator.is_active == 1){
                    iterator.search_is_published=true 
                }else if(iterator.is_active == 0){
                    iterator.search_is_draft=true
                }
            }
            for (const iterator1 of rows) {
                if(iterator1.admin_id == data.userid && iterator1.is_active == 0){
                    iterator1.search_is_created_by_me=true 
                }
            }
            return rows;
        }
        else {
            return [];
        }
    }else if(data.searh_type == "draft" && data.userid != "undefined"){
        let queryVal = "select * from courses where is_active = 0 and admin_id = " + JSON.stringify(data.userid) + "and course_name LIKE '%"+data.search_string+"%'"+
         "ORDER BY UNIX_TIMESTAMP(created_at)"+ orderby + " limit " + limit_record + " OFFSET " + skip_record;
        const rows = await query(queryVal);        
        if (rows.length > 0) {
            for (const iterator of rows) {
                iterator.author_details = JSON.parse(iterator.author_details);
                iterator.course_content_details = JSON.parse(iterator.course_content_details);
                iterator.parent_sub_category_id = JSON.parse(iterator.parent_sub_category_id);
                iterator.category_id = JSON.parse(iterator.category_id);
                iterator.coursepartner_details = JSON.parse(iterator.coursepartner_details);
                iterator.takeway_details = JSON.parse(iterator.takeway_details);
                iterator.pre_requisite = JSON.parse(iterator.pre_requisite)
                iterator.super_sub_category_id = JSON.parse(iterator.super_sub_category_id)
                iterator.catalogue_id = JSON.parse(iterator.catalogue_id)
                if(iterator.is_published == 1 && iterator.is_active == 1){
                    iterator.search_is_published=true 
                }else if(iterator.is_active == 0){
                    iterator.search_is_draft=true
                }
            }
            for (const iterator1 of rows) {
                if(iterator1.admin_id == data.userid && iterator1.is_active == 0){
                    iterator1.search_is_created_by_me=true 
                }
            }
            return rows;
        }
        else {
            return [];
        }
    }else if(data.searh_type == "undefined" && data.userid != "undefined"){
        let queryVal = "select * from courses where admin_id = " + JSON.stringify(data.userid) + "and course_name LIKE '%"+data.search_string+"%'"+
        "ORDER BY UNIX_TIMESTAMP(created_at)"+ orderby + " limit " + limit_record + " OFFSET " + skip_record;
        const rows = await query(queryVal);        
        if (rows.length > 0) {
            for (const iterator of rows) {
                iterator.author_details = JSON.parse(iterator.author_details);
                iterator.course_content_details = JSON.parse(iterator.course_content_details);
                iterator.parent_sub_category_id = JSON.parse(iterator.parent_sub_category_id);
                iterator.category_id = JSON.parse(iterator.category_id);
                iterator.coursepartner_details = JSON.parse(iterator.coursepartner_details);
                iterator.takeway_details = JSON.parse(iterator.takeway_details);
                iterator.pre_requisite = JSON.parse(iterator.pre_requisite)
                iterator.super_sub_category_id = JSON.parse(iterator.super_sub_category_id)
                iterator.catalogue_id = JSON.parse(iterator.catalogue_id)
                if(iterator.is_published == 1 && iterator.is_active == 1){
                    iterator.search_is_published=true 
                }else if(iterator.is_active == 0){
                    iterator.search_is_draft=true
                }
            }
            for (const iterator1 of rows) {
                if(iterator1.admin_id == data.userid && iterator1.is_active == 0){
                    iterator1.search_is_created_by_me=true 
                }
            }
            return rows;
        }
        else {
            return [];
        }
    }else if(data.searh_type == "undefined" && data.userid == "undefined"){
        let queryVal = "select * from courses where course_name LIKE '%"+data.search_string+"%'"+
         "ORDER BY UNIX_TIMESTAMP(created_at)"+ orderby + " limit " + limit_record + " OFFSET " + skip_record;
        const rows = await query(queryVal);        
        if (rows.length > 0) {
            for (const iterator of rows) {
                iterator.author_details = JSON.parse(iterator.author_details);
                iterator.course_content_details = JSON.parse(iterator.course_content_details);
                iterator.parent_sub_category_id = JSON.parse(iterator.parent_sub_category_id);
                iterator.category_id = JSON.parse(iterator.category_id);
                iterator.coursepartner_details = JSON.parse(iterator.coursepartner_details);
                iterator.takeway_details = JSON.parse(iterator.takeway_details);
                iterator.pre_requisite = JSON.parse(iterator.pre_requisite)
                iterator.super_sub_category_id = JSON.parse(iterator.super_sub_category_id)
                iterator.catalogue_id = JSON.parse(iterator.catalogue_id)
                if(iterator.is_published == 1 && iterator.is_active == 1){
                    iterator.search_is_published=true 
                }else if(iterator.is_active == 0){
                    iterator.search_is_draft=true
                }
            }
            for (const iterator1 of rows) {
                if(iterator1.admin_id == data.userid && iterator1.is_active == 0){
                    iterator1.search_is_created_by_me=true 
                }
            }
            return rows;
        }
        else {
            return [];
        }
    }
    }
    catch (err) {
        console.log(err);
        return {success:false,message:err}
    }
}
let admin_course_search_count = async (data) => { 
    try {
        if(data.searh_type == "published" && data.userid == "undefined"){
        let queryVal = "select count(*) as count from courses";
        if(data.search_string) queryVal = queryVal + " where is_published = 1 and is_active = 1 and course_name LIKE '%"+data.search_string+"%'";
        const rows = await query(queryVal);

            return rows[0].count;
        }else if(data.searh_type == "created" && data.userid == "undefined"){
            let queryVal = "select count(*) as count from courses";
            if(data.search_string) queryVal = queryVal + " where is_active = 0 and course_name LIKE '%"+data.search_string+"%'";
            const rows = await query(queryVal);
    
                return rows[0].count;
        }else if(data.searh_type == "draft" && data.userid == "undefined"){
            let queryVal = "select count(*) as count from courses where is_active = 0 ";
            if(data.search_string) queryVal = queryVal + " and course_name LIKE '%"+data.search_string+"%'";
            const rows = await query(queryVal);
    
                return rows[0].count;
        }else if(data.searh_type == "published" && data.userid != "undefined"){  
        let queryVal = "select count(*) as count from courses";
        if(data.search_string) queryVal = queryVal + " where  is_published = 1 and is_active = 1 and admin_id = " + JSON.stringify(data.userid) +" and course_name LIKE '%"+data.search_string+"%'";
        const rows = await query(queryVal);

            return rows[0].count;
        }else if(data.searh_type == "created" && data.userid != "undefined"){  
            let queryVal = "select count(*) as count from courses";
            if(data.search_string) queryVal = queryVal + " where  is_active = 0 and admin_id = " + JSON.stringify(data.userid) +" and course_name LIKE '%"+data.search_string+"%'";
            const rows = await query(queryVal);
    
                return rows[0].count;
        }else if(data.searh_type == "draft" && data.userid != "undefined"){
            let queryVal1 = "select count(*) as count from courses where is_active = 0 and admin_id = " + JSON.stringify(data.userid);
            if(data.search_string) queryVal1 = queryVal1 + " and course_name LIKE '%"+data.search_string+"%'";
            const rows = await query(queryVal1);
    
                return rows[0].count;
        }else if(data.searh_type == "undefined" && data.userid != "undefined"){  
            let queryVal = "select count(*) as count from courses";
            if(data.search_string) queryVal = queryVal + " where admin_id = " + JSON.stringify(data.userid) +" and course_name LIKE '%"+data.search_string+"%'";
            const rows = await query(queryVal);
    
                return rows[0].count;
        }else if(data.searh_type == "undefined" && data.userid == "undefined"){  
            let queryVal = "select count(*) as count from courses";
            if(data.search_string) queryVal = queryVal + " where course_name LIKE '%"+data.search_string+"%'";
            const rows = await query(queryVal);
    
                return rows[0].count;
        }
    }
    catch (err) {
        console.log(err);
    }
};

let searchcoursesbycategory = async (data) => {
    try {
        var query2;
        if(data.course_type.length > 0){
            data.course_type = data.course_type.toString();
            data.course_type = data.course_type.replace(/,/g, '","');
        }
        if (data.input_type == "catalogue") {
            if (data.course_type.length > 0 && data.search_string != "undefined"){
                query2 = "select * from courses where catalogue_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name rlike '" + data.search_string + "' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1";
            }
            else if(data.course_type.length > 0){
                query2 = "select * from courses where catalogue_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1";
            }
            else if(data.search_string != "undefined"){
                query2 = "select * from courses where catalogue_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name rlike '" + data.search_string + "' and is_published = 1 and is_active = 1";
            }
            else{
                return [];
            }
        }
        else if (data.input_type == "category") {
            if (data.course_type.length > 0 && data.search_string != "undefined"){
                query2 = "select * from courses where category_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name rlike '" + data.search_string + "' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1";
            }
            else if(data.course_type.length > 0){
                query2 = "select * from courses where category_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1";
            }
            else if(data.search_string != "undefined"){
                query2 = "select * from courses where category_id rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name rlike '" + data.search_string + "' and is_published = 1 and is_active = 1";
            }
            else{
                return [];
            }
        }
        else if (data.input_type == "subcategory") {
            if (data.course_type.length > 0 && data.search_string != "undefined"){
                query2 = "select * from courses where parent_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name rlike '" + data.search_string + "' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1";
            }
            else if(data.course_type.length > 0){
                query2 = "select * from courses where parent_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1";
            }
            else if(data.search_string != "undefined"){
                query2 = "select * from courses where parent_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name rlike '" + data.search_string + "' and is_published = 1 and is_active = 1";
            }
            else{
                return [];
            }
        }
        else if (data.input_type == "supersubcategory") {
            if (data.course_type.length > 0 && data.search_string != "undefined"){
                query2 = "select * from courses where super_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name rlike " + data.search_string + "' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1";
            }
            else if(data.course_type.length > 0){
                query2 = "select * from courses where super_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_type in (" + JSON.stringify(data.course_type) + ") and is_published = 1 and is_active = 1";
            }
            else if(data.search_string != "undefined"){
                query2 = "select * from courses where super_sub_category_id  rlike '[[:<:]]" + data.input_id + "[[:>:]]' and course_name rlike '" + data.search_string + "' and is_published = 1 and is_active = 1";
            }
            else{
                return [];
            }
        }
        query2 = query2.replace(/\\/g,'');
        const rows = await query(query2);
        // Sonar qube fix --> rows.length >= 0 changed to rows.length > 0
        if (rows.length > 0) {
            for (const iterator of rows) {
                iterator.author_details = JSON.parse(iterator.author_details);
                iterator.course_content_details = JSON.parse(iterator.course_content_details);
                iterator.parent_sub_category_id = JSON.parse(iterator.parent_sub_category_id);
                iterator.category_id = JSON.parse(iterator.category_id);
                iterator.coursepartner_details = JSON.parse(iterator.coursepartner_details);
                iterator.takeway_details = JSON.parse(iterator.takeway_details);
                iterator.pre_requisite = JSON.parse(iterator.pre_requisite)
                iterator.is_published = true
                iterator.is_active = true
                iterator.super_sub_category_id = JSON.parse(iterator.super_sub_category_id)
                iterator.catalogue_id = JSON.parse(iterator.catalogue_id)
            }
            return rows;
        }
        else {
            return [];
        }
    }
    catch (err) {
        console.log(err);
    }
};

let getFilterData = async (data) => {
    try {
        var limit_record = 10;
        var skip_record = parseInt(data.pagenumber) * parseInt(limit_record);
        var query1;
        var queryVal;

        var course_type_length = data.course_type.length
        var course_language_length = data.course_language.length
        if (data.course_type.length > 0) {
            data.course_type = data.course_type.toString();
            data.course_type = data.course_type.replace(/,/g, '","');
        }
        if (data.course_language.length > 0) {
            data.course_language = data.course_language.toString();
            data.course_language = data.course_language.replace(/,/g, '","');
        }   

            queryVal = "select * from courses where is_published = 1 and is_active = 1";
            if(data.catalogue_id) {
                queryVal = queryVal + " and catalogue_id rlike '[[:<:]]" + data.catalogue_id + "[[:>:]]' ";
            }
            if(data.category_id) {
                queryVal = queryVal + " and category_id rlike '[[:<:]]" + data.category_id + "[[:>:]]' ";
            }
            if(data.sub_category_id) {
                queryVal = queryVal + " and parent_sub_category_id  rlike '[[:<:]]" + data.sub_category_id + "[[:>:]]'";
            }
            if(data.super_sub_category_id) {
                queryVal = queryVal + " and super_sub_category_id  rlike '[[:<:]]" + data.super_sub_category_id + "[[:>:]]'";
            }
            if (course_type_length > 0) {
                queryVal = queryVal + " and course_type in (" + JSON.stringify(data.course_type) + ") ";
            }
            if (data.search_string != "undefined") {
                queryVal = queryVal + " and course_name LIKE '%" + data.search_string + "%' ";
            }
            if (course_language_length > 0) {
                queryVal = queryVal + " and course_language in (" + JSON.stringify(data.course_language) + ") ";
            }
            if (data.publishedFromDate) {
                queryVal = queryVal + " and created_at >= '" + data.publishedFromDate + "' ";
            }
            if (data.publishedToDate) {
                queryVal = queryVal + " and created_at <= '" + data.publishedToDate + "' ";
            }
            if (data.pagenumber != "undefined") {
                query1 = queryVal + " ORDER BY UNIX_TIMESTAMP (created_at) DESC " + "limit " + limit_record + " OFFSET " + skip_record;
            }
            else {
                query1 = queryVal + " ORDER BY UNIX_TIMESTAMP (created_at) DESC ";
            }
        
        query1 = query1.replace(/\\/g, '');
        const rows = await query(query1);
        if (rows.length > 0) {
            for (const iterator of rows) {
                iterator.author_details = JSON.parse(iterator.author_details);
                iterator.course_content_details = JSON.parse(iterator.course_content_details);
                iterator.parent_sub_category_id = JSON.parse(iterator.parent_sub_category_id);
                iterator.category_id = JSON.parse(iterator.category_id);
                iterator.coursepartner_details = JSON.parse(iterator.coursepartner_details);
                iterator.takeway_details = JSON.parse(iterator.takeway_details);
                iterator.pre_requisite = JSON.parse(iterator.pre_requisite)
                iterator.super_sub_category_id = JSON.parse(iterator.super_sub_category_id)
                iterator.catalogue_id = JSON.parse(iterator.catalogue_id)
                //iterator.published_on = JSON.parse(iterator.published_on)
            }
            return rows;
        }
        else {
            return []
        }
    }
    catch (err) {
        console.log(err);
    }
};


module.exports = {
    viewcourse,
    usercourse,
    getallcategory,
    getsubcategory,
    getsupersubcategory,
    getsubcategorycourses,
    allcourses,
    track_course_dtl,
    coursescreatedbyme,
    coursespublishedbyme,
    publishcourse,
    draftcourse,
    coursescreatedbymecount,
    coursespublishedbymecount,
    draftcoursecount,
    default_category,
    getcategoryadmin,
    getCategoryList,
    getSubCategoryList,
    getSuperSubCategoryList,
    courseCreationInES,
    getsubcategorycoursescount,
    update_course_count,
    getAllCourses,
    getallfreecourses,
    getallfreecoursescount,
    getcoursesbytype,
    getcoursesbytypecount,
    admin_course_search,
    admin_course_search_count,
    courseUpdationInES,
    searchcoursesbycategory,
    getFilterData,
    // sendpublisheddata
};