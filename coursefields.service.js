const invoke = require("../../lib/http/invoke");
var mysql = require('mysql');
// var connection = mysql.createPool(process.env.MYSQL_DB);
var connection = require('../../config');
const util = require('util');
const query = util.promisify(connection.query).bind(connection);
let _ = require('lodash');
const { Validator } = require('node-input-validator');
var otpGenerator = require('otp-generator');
var moment = require("moment");
var mySqlPro = require('../../lib/util/http');
const createCsvWriter = require('csv-writer').createObjectCsvWriter;
var asyncLoop = require('node-async-loop');
var mysql_to_mongo = require('../mysql_to_mongo_migr/mysql_to_monog_migr.service');

let course_fields_validation = async (data) => {
    try {
        const validate_schema = new Validator(data, {
            "course_description": 'required|minLength:1|string',
            "course_name": 'required|minLength:1|string',
            "course_mode": 'required|minLength:1|string',
            "version": 'required|minLength:1|string',
            "location": 'required|minLength:1|string',
            "course_start_datetime": 'required|minLength:1|string',
            "course_end_datetime": 'required|minLength:1|string',
            "advertised_start": 'required|minLength:1|string',
            "course_img_url": 'required|minLength:1|string',
            "social_sharing_url": 'required|minLength:1|string',
            "certificate_display_behaviour": 'required|minLength:1|string',
            "certificates_show_before_end": 'required|minLength:1|string',
            "certificate_html_view_enabled": 'required|minLength:1|integer',
            "has_any_active_web_certificate": 'required|minLength:1|integer',
            "certificate_name": 'required|minLength:1|string',
            "lowest_passing_grade": 'required|minLength:1|string',
            "mobile_available": 'required|minLength:1|string',
            "visible_to_staff_only": 'required|minLength:1|integer',
            "pre_requisite": 'required|minLength:1|string',
            "enrollment_start": 'required|minLength:1|string',
            "enrollment_end": 'required|minLength:1|string',
            "invitation_only": 'required|minLength:1|integer',
            "max_student_enrollments_allowed": 'required|minLength:1|integer',
            "announcement": 'required|minLength:1|string',
            "catalog_visibility": 'required|minLength:1|integer',
            "course_video_url": 'required|minLength:1|string',
            "short_description": 'required|minLength:1|string',
            "self_paced": 'required|minLength:1|integer',
            "marketing_url": 'required|minLength:1|string',
            "course_language": 'required|minLength:1|string',
            "certificate_available_date": 'required|minLength:1|string',
            "author_details": 'required|minLength:1|array',
            "course_content_details": 'required|minLength:1|array',
            "article_count": 'required|minLength:1|integer',
            "downloadable_resource_count": 'required|minLength:1|integer',
            "course_level": 'required|minLength:1|string',
            "step_towards": 'required|minLength:1|string',
            "rating": 'required|minLength:1|string',
            "price": 'required|minLength:1|string',
            "what_will_you_learn": 'required|minLength:1|string',
            "course_category": 'required|minLength:1|string',
            "course_type": 'required|minLength:1|string',
            "parent_sub_category_id": 'required|minLength:1|array',
            "category_id": 'required|minLength:1|array',
            "created_by": 'required|minLength:1|string',
            "updated_by": 'required|minLength:1|string',
            "admin_id": 'required|minLength:1|string',
            "is_published": 'required|minLength:1|integer',
            "preview_video": 'required|minLength:1|string',
            "learner_count": 'required|minLength:1|integer',
            "coursepartner_details": 'required|minLength:1|array',
            "takeway_details": 'required|minLength:1|array',
            "courseMetaData": 'required|object',
            "is_active": 'required|minLength:1|integer',
            "published_by": 'required|minLength:1|string',
            "publisher_id": 'required|minLength:1|string',
            "updated_by_id": 'required|minLength:1|string',
            "published_on": 'required|minLength:1|string'
        });
        var result = await validate_schema.check();
        if (!result) {
            return validate_schema.errors;
        }
        else {
            return true
        }
    }
    catch (err) {
        console.log(err);
    }
}

let coursecreation = async (data) => {
    try {
        data.course_id = otpGenerator.generate(8, { upperCase: false, specialChars: false });
        data.created_at = new Date();
        data.updated_at = new Date();
        data.author_details = JSON.stringify(data.author_details);
        data.pre_requisite = JSON.stringify(data.pre_requisite);
        data.course_content_details = JSON.stringify(data.course_content_details);
        data.parent_sub_category_id = JSON.stringify(data.parent_sub_category_id);
        data.category_id = JSON.stringify(data.category_id);
        data.coursepartner_details = JSON.stringify(data.coursepartner_details);
        data.takeway_details = JSON.stringify(data.takeway_details);
        data.courseMetaData = JSON.stringify(data.courseMetaData);
        data.drm = JSON.stringify(data.drm);
        var insertin = JSON.parse(JSON.stringify(data));
        var querie = "INSERT INTO courses  SET ?;";
        const rows = await query(querie, [insertin]);
        if (rows.affectedRows == 1) {
            var status = {
                status: true,
                course_id: data.course_id
            }
            return status
        }
        else {
            return false
        }
    }
    catch (err) {
        if (err.message.slice(0, 12) == "ER_DUP_ENTRY") {
            return "course name already exists"
        }
        else {
            console.log(err);
        }
    }
};

let course_creation = async (data) => {
    try {
        var format_data = await formatmongodata(data);
        var postdata = {
            database: 'course',
            model: 'courses',
            docType: 0,
            query: format_data
        };
        let responsedata = await invoke.makeHttpCall("post", "insert", postdata);
        if (responsedata.data._id != undefined) {
            return {status: true,data:responsedata.data};
        }
        else {
            return {status: false}
        }
    }
    catch (err) {
        if (err.message.slice(0, 12) == "ER_DUP_ENTRY") {
            return "course name already exists"
        }
        else {
            console.log(err);
        }
    }
};

let formatmongodata = async (data) => {
    try {
        if (data.certificate_html_view_enabled != undefined) {
            if (data.certificate_html_view_enabled == 1) {
                data.certificate_html_view_enabled = true
            }
            else {
                data.certificate_html_view_enabled = false
            }
        }
        if (data.has_any_active_web_certificate != undefined) {
            if (data.has_any_active_web_certificate == 1) {
                data.has_any_active_web_certificate = true
            }
            else {
                data.has_any_active_web_certificate = false
            }
        }
        if (data.visible_to_staff_only != undefined) {
            if (data.visible_to_staff_only == 1) {
                data.visible_to_staff_only = true
            }
            else {
                data.visible_to_staff_only = false
            }
        }
        if (data.invitation_only != undefined) {
            if (data.invitation_only == 1) {
                data.invitation_only = true
            }
            else {
                data.invitation_only = false
            }
        }
        if (data.catalog_visibility != undefined) {
            if (data.catalog_visibility == 1) {
                data.catalog_visibility = true
            }
            else {
                data.catalog_visibility = false
            }
        }
        if (data.self_paced != undefined) {
            if (data.self_paced == 1) {
                data.self_paced = true
            }
            else {
                data.self_paced = false
            }
        }
        return data
    }
    catch (err) {
        console.log(err);
    }
};

let updatecourse = async (data) => {
    try {
        data.author_details = JSON.stringify(data.author_details);
        data.pre_requisite = JSON.stringify(data.pre_requisite);
        data.course_content_details = JSON.stringify(data.course_content_details);
        data.parent_sub_category_id = JSON.stringify(data.parent_sub_category_id);
        data.category_id = JSON.stringify(data.category_id);
        data.coursepartner_details = JSON.stringify(data.coursepartner_details);
        data.takeway_details = JSON.stringify(data.takeway_details);
        data.courseMetaData = JSON.Stringify(data.courseMetaData);
        data.updated_at = new Date();
        data.drm = JSON.stringify(data.drm);
        var insertin = JSON.parse(JSON.stringify(data));
        var querie = "UPDATE courses  SET ? WHERE course_id = ?";
        const rows = await query(querie, [insertin, insertin.course_id]);
        // Sonar qube fix --> returns only variable instead of boolean in if else conditions
        var result;
            if (rows.affectedRows == 1) {
                result = true
            }
            else {
                result = false
            }
            return result;
    }
    catch (err) {
        if (err.message.slice(0, 12) == "ER_DUP_ENTRY") {
            return "course name already exists"
        }
        else {
            console.log(err);
        }
    }
};

let update_course = async (data) => {
    try {
        var final_json;
        var final_doc_type;
        data.updated_at = new Date();
        var format_data = await formatmongodata(data);
        var getdata = {
            database: 'course',
            model: 'courses',
            docType: 1,
            query: { "course_id": data.course_id }
        };
        let get_resposne_data = await invoke.makeHttpCall("post", "readData", getdata);
        if (get_resposne_data.data.length != 0 ) {
            delete format_data.category_id
            delete format_data.parent_sub_category_id
            final_json = {
                "filter": { "course_id": data.course_id },
                "update": format_data
            };
            final_doc_type = 1;
        } else {
            final_json = format_data;
            final_doc_type = 0;
        }
        var postdata = {
            database: 'course',
            model: 'courses',
            docType: final_doc_type,
            query: final_json
        };

        let responsedata = await invoke.makeHttpCall("post", "insert", postdata);
        var result;
        if (responsedata.data.course_id != undefined) {
            result = true;

            // ------------- update course name parallely wherever course name is localised ---
            let updateJSON = {
                "filter": { "courseid": data.course_id },
                "update": { "coursename": format_data.course_name }
            }
            var activityPostData = {
                database: 'course',
                model: 'activity_details',
                docType: 3,
                query: {
                    "filter": {"courseid": data.course_id  },
                    "update": {
                        // $set: { "coursename": format_data.course_name }
                     "$set": { coursename: format_data.course_name, "moduledetails.$[modArrayDoc].topicdetails.$[topicArrayDoc].coursename": format_data.course_name }
                      }
                },
                options: { arrayFilters: [ {"modArrayDoc.topicdetails.courseid": data.course_id}, { "topicArrayDoc.courseid": data.course_id } ] }
            };

            await invoke.makeHttpCall("post", "insert", activityPostData);
            var moduleDetailsPostData = {
                database: 'wca',
                model: 'module_details',
                docType: 1,
                query: updateJSON
            };
            await invoke.makeHttpCall("post", "insert", moduleDetailsPostData);
            var batchDetailsPostData = {
                database: 'course',
                model: 'batch_details',
                docType: 3,
                query: {
                    "filter": {"course_details.id": data.course_id  },
                    "update": {
                        $set: { "course_details.$.name": format_data.course_name }
                      }
                }
            };
            await invoke.makeHttpCall("post", "insert", batchDetailsPostData);
            // var courseupdatedata = {
            //     database: 'course',
            //     model: 'courses',
            //     docType: 3,
            //     query: {
            //         "filter": {"course_id": data.course_id  },
            //         "update": {
            //             $set: { "course_name": format_data.course_name }
            //           }
            //     }
            // };
            // await invoke.makeHttpCall("post", "insert", courseupdatedata);
            var course_gallery_data = {
                database: 'course',
                model: 'course_gallery',
                docType: 3,
                query: {
                    "filter": {"courseid": data.course_id  },
                    "update": {
                        $set: { "coursename": format_data.course_name }
                      }
                }
            };
            await invoke.makeHttpCall("post", "insert", course_gallery_data);
            var forum_data = {
                database: 'course',
                model: 'engineersforum',
                docType: 3,
                query: {
                    "filter": {"courseId": data.course_id  },
                    "update": {
                        $set: { "courseName": format_data.course_name }
                      }
                }
            };
            await invoke.makeHttpCall("post", "insert", forum_data);
            var assessment_data = {
                database: 'user',
                model: 'assessment_info',
                docType: 3,
                query: {
                    "filter": {"course_details.course_id":data.course_id, "users.courseid": data.course_id  },
                    "update": {
                        $set: { "users.$.coursename": format_data.course_name,"course_details.course_name":format_data.course_name }
                      }
                }
            };
            await invoke.makeHttpCall("post", "insert", assessment_data);
            var DF_forum_data = {
                database: 'user',
                model: 'comment_status',
                docType: 3,
                query: {
                    "filter": {"course_details.course_id": data.course_id  },
                    "update": {
                        $set: { "course_details.course_name": format_data.course_name }
                      }
                }
            };
            await invoke.makeHttpCall("post", "insert", DF_forum_data);
            var player_data = {
                database: 'user',
                model: 'player_module_dtl',
                docType: 3,
                query: {
                    "filter": {"course_id": data.course_id  },
                    "update": {
                        $set: { "course_name": format_data.course_name }
                      }
                }
            };
            await invoke.makeHttpCall("post", "insert", player_data);
            // ------------- update course name parallely wherever course name is localised ---


            return result;
        }
        else {
            result = false;
            return result;
        }
    }
    catch (err) {
        console.log(err);
    }
};

let checkcoursename = async (data) => {
    try {
        var post_data = {
            database: 'course',
            model: 'courses',
            docType: 1,
            query:[{$match:{"course_name":{ "$regex": data.course_name, "$options": "i" }}}]
        };
        let rows = await invoke.makeHttpCall("post", "aggregateData", post_data);
        if (rows.data.length > 0) {
            return "course name already exists"
        }
        else {
            return true
        }
    }
    catch (err) {
        console.log(err);
    }
};
let playerstatusdetail = async (params) => {
    try {
        var limit_record = 10;
        var skip_record = parseInt(params.pagenumber) * parseInt(limit_record);
        var postdata = {
            database: 'user',
            model: 'login_history',
            docType: 1,
            query: [
                // {$sort: {_id: -1}},
                {
                    $group: {
                        _id: { "user_id": "$user_id", "login_detail1": "$login_detail1" }, login_cnt: { $sum: 1 },
                        "login_detils": {
                            "$addToSet":
                            {
                                "user_id": "$user_id",
                                "login_time": "$login_time",
                                "is_admin": "$is_admin",
                                "login_detail1": "$login_detail1"
                            }
                        }
                    }
                },
                //make last record
                {
                    $project:
                    {

                        last_login: { $arrayElemAt: ["$login_detils", -1] }
                    }
                },

                //username
                { $addFields: { object_id_user_id: { $toObjectId: "$_id.user_id" } } },
                {
                    $lookup: {
                        from: "users_v2",
                        localField: "object_id_user_id",
                        foreignField: "_id",
                        as: "user_name"
                    },

                },
                { $unwind: "$user_name" },
                { $project: { _id: 0, username: "$user_name.username", user_id: "$user_name.user_id", last_login: 1,
                user_group:"$user_name.group_mapping.group_id",full_name:"$user_name.full_name"} },
                {
                    $lookup: {
                        from: "player_module_dtl",
                        localField: "user_id",
                        foreignField: "user_id",
                        as: "player_detail"
                    }
                },
                { $unwind: "$player_detail" },
                { $sort: { "player_detail.updated_on": -1 } },
                {
                    $project: {
                        _id: 0, user_id: 1, last_login: 1,
                        course_id: "$player_detail.course_id", username: 1, 
                        // Sonar qube fix --> user_id is already projected
                        // user_id: 1, 
                        user_group: 1, full_name: 1, player_detail: 1, "lst_login": "$player_detail.updated_on"
                    }
                },                
                { "$skip": skip_record },
                { "$limit": limit_record }
            ]
        };

        let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
        if (responsedata && responsedata.data && responsedata.data.length > 0) {
            return { success: true, message: responsedata.data }
        } else {
            return false
        }
    } catch (error) {
        // Sonar qube fix --> if and else condition gives same response
        // if (error && error.code == 'ECONNREFUSED') {
        //     return { success: false, status: 'Dataservice down please up.' }
        // }
        // else {
            return { success: false, status: 'Dataservice down please up.' }
    //     }
    }
}
let arrayngecoursename = async (params) => {
    try {
        for (const iterator of params) {
            // Sonar qube fix --> i and courseArray are declared but not used
            // var i = 0, courseArray = []
            if (iterator.player_detail) {
                //for (const iteratorpdtl of iterator.player_detail.course_dtl) {
                if (iterator.player_detail.course_dtl.course_id) {
                    var doc_type = 1;
                    iterator.course_id=iterator.player_detail.course_dtl.course_id;
                    iterator.doc_type = doc_type;
                    let getcoursebyidDetail = await mysql_to_mongo.sp_getcourse_basedon_id(iterator)
                    if (getcoursebyidDetail.message.length > 0)
                        iterator.player_detail.course_dtl.course_name = getcoursebyidDetail.message[0].course_name
                }
                //}
            }
        }
        return { success: true, message: params }
    } catch (error) {
        return { success: false, message: error }
    }

}
let getcoursebyid = async (params) => {
    return new Promise((resolve, reject) => {
        mySqlPro.getcoursebyid(params, connection, function (err, data) {
            if (err) {
                reject(err)
            } else {
                resolve(data);
            }
        })
    })
}
let getcoursedynamically = async (params) => {
    try {

        for (const iterator of params) {
            var allcourse = []
            if (iterator.player_detail) {
                //for (const iteratorpdtl of iterator.player_detail.course_dtl) {
                if (iterator.player_detail.course_dtl.course_id != null && iterator.player_detail.course_dtl.course_id != undefined) {
                    allcourse.push(iterator.player_detail.course_dtl.course_id)
                }

                if (allcourse.length != 10) {
                    var lent = allcourse.length
                    for (var i = 0; i < 10 - lent; i++) {
                        allcourse.push('')
                    }
                }
                // Sonar qube fix --> popularcourse is defined but not used
                // var popularcourse = []
                let gettopfivewishlist = await mysql_to_mongo.sp_top_10_data(allcourse)
                if (gettopfivewishlist.message.length > 0) {
                    iterator.player_detail.course_dtl.course_name = gettopfivewishlist.message[0].course_name
                }

            }
        }
        return { success: true, message: params }
    } catch (error) {
        return { success: false, message: error }
    }

}
let gettop10coursewithlist = async (params) => {
    return new Promise((resolve, reject) => {
        mySqlPro.gettop10coursewithlist(params, connection, function (err, data) {
            if (err) {
                reject(err)
            } else {
                resolve(data);
            }
        })
    })
}
let generateCsvFile = async (params) => {
    try {

        const csvWriter = createCsvWriter({
            path: 'out.csv',
            header: [
                { id: 'grp_name', title: 'Group Name' },
                { id: 'user_name', title: 'User Name' },
                { id: 'full_name', title: 'Full Name' },
                { id: 'coursename', title: 'Course Name' },
                { id: 'percent', title: '%' },
                { id: 'status', title: 'Status' },
                { id: 'lst_login', title: 'Last Login' },
            ]
        });
        var arrayData = []
        asyncLoop(params, async function (iterator, callback) {
            var jsonData = {
                grp_name: iterator.user_group.group_name,
                user_name: iterator.username,
                full_name: iterator.full_name.full_name,
                coursename: iterator.player_detail.course_dtl.course_name,
                percent: iterator.player_detail.course_dtl.course_percentage,
                status: iterator.player_detail.course_dtl.status,
                lst_login: iterator.lst_login
            }
            arrayData.push(jsonData)
            callback()
        }, async function (err) {
            if (err) {
                return err;
            } else {
                csvWriter.writeRecords(arrayData).then(() => console.log('The CSV file was written successfully'));

            }
        })

    } catch (error) {
        return { success: false, message: error }
    }
}

let playerstatusdetail_report = async (params) => {
    try {

        var postdata = {
            database: 'user',
            model: 'login_history',
            docType: 1,
            query: [

                {
                    $group: {
                        _id: { "user_id": "$user_id", "login_detail1": "$login_detail1" }, login_cnt: { $sum: 1 },
                        "login_detils": {
                            "$addToSet":
                            {
                                "user_id": "$user_id",
                                "login_time": "$login_time",
                                "is_admin": "$is_admin",
                                "login_detail1": "$login_detail1"
                            }
                        }
                    }
                },
                //make last record
                {
                    $project:
                    {

                        last_login: { $arrayElemAt: ["$login_detils", -1] }
                    }
                },

                //username
                { $addFields: { object_id_user_id: { $toObjectId: "$_id.user_id" } } },
                {
                    $lookup: {
                        from: "users_v2",
                        localField: "object_id_user_id",
                        foreignField: "_id",
                        as: "user_name"
                    },

                },
                { $unwind: "$user_name" },

                { $project: { _id: 0, username: "$user_name.username", user_id: "$user_name.user_id", last_login: 1,
                user_group:"$user_name.group_mapping.group_id",full_name:"$user_name.full_name"} },
                //player
                {
                    $lookup: {
                        from: "player_module_dtl",
                        localField: "user_id",
                        foreignField: "user_id",
                        as: "player_detail"
                    }
                },
                { $unwind: "$player_detail" },
                { $sort: { "player_detail.updated_on": -1 } },
                {
                    $project: {
                        _id: 0, user_id: 1, last_login: 1,
                        course_id: "$player_detail.course_id", username: 1, 
                        // Sonar qube fix --> user_id is already projected
                        // user_id: 1, 
                        user_group: 1, full_name: 1, player_detail: 1, "lst_login": "$player_detail.updated_on"
                    }
                }
            ]
        };

        let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
        if (responsedata && responsedata.data && responsedata.data.length > 0) {
            return { success: true, message: responsedata.data }
        } else {
            return false
        }
    } catch (error) {
        // Sonar qube fix --> returns same response in if else conditions
        // if (error && error.code == 'ECONNREFUSED') {
        //     return { success: false, status: 'Dataservice down please up.' }
        // }
        // else {
            return { success: false, status: 'Dataservice down please up.' }
        // }
    }
}
let searchcoursebasedonanything = async (params) => {
    try {
        return new Promise((resolve, reject) => {
            mySqlPro.CoursesByNameProcedure(params, connection, function (err, data) {
                if (err) {
                    reject(err)
                } else {
                    resolve(data);
                }
            })
        })
    } catch (error) {
        // Sonar qube fix --> returns same response in if else conditions
        // if (error && error.code == 'ECONNREFUSED') {
        //     return { success: false, status: 'Dataservice down please up.' }
        // }
        // else {
            return { success: false, status: 'Dataservice down please up.' }
        // }
    }
}
let playerstatusdetail_totalcount = async (params) => {
    try {

        var postdata = {
            database: 'user',
            model: 'login_history',
            docType: 1,
            query: [

                {
                    $group: {
                        _id: { "user_id": "$user_id", "login_detail1": "$login_detail1" }, login_cnt: { $sum: 1 },
                        "login_detils": {
                            "$addToSet":
                            {
                                "user_id": "$user_id",
                                "login_time": "$login_time",
                                "is_admin": "$is_admin",
                                "login_detail1": "$login_detail1"
                            }
                        }
                    }
                },
                //make last record
                {
                    $project:
                    {

                        last_login: { $arrayElemAt: ["$login_detils", -1] }
                    }
                },

                //username
                { $addFields: { object_id_user_id: { $toObjectId: "$_id.user_id" } } },
                {
                    $lookup: {
                        from: "users_v2",
                        localField: "object_id_user_id",
                        foreignField: "_id",
                        as: "user_name"
                    },

                },
                { $unwind: "$user_name" },
                { $project: { _id: 0, username: "$user_name.username", user_id: "$user_name.user_id", last_login: 1,
                user_group:"$user_name.group_mapping.group_id",full_name:"$user_name.full_name"} },
                //player
                {
                    $lookup: {
                        from: "player_module_dtl",
                        localField: "user_id",
                        foreignField: "user_id",
                        as: "player_detail"
                    }
                },
                { $unwind: "$player_detail" },
                { "$group": { "_id": null, "count": { "$sum": 1 } } }
            ]
        };

        let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
        if (responsedata && responsedata.data && responsedata.data.length > 0) {
            return { success: true, message: responsedata.data[0].count }
        } else {
            return false
        }
    } catch (error) {
        // Sonar qube fix --> returns same response in if else conditions
        // if (error && error.code == 'ECONNREFUSED') {
        //     return { success: false, status: 'Dataservice down please up.' }
        // }
        // else {
            return { success: false, status: 'Dataservice down please up.' }
        // }
    }
}
let searchRestofTheResult = async (params) => {
    try {
        var postdata = {
            database: 'user',
            model: 'login_history',
            docType: 1,
            query: [
                { $match: { "course_id": params.course_id } },
                {
                    $group: {
                        _id: { "user_id": "$user_id", "login_detail1": "$login_detail1" }, login_cnt: { $sum: 1 },
                        "login_detils": {
                            "$addToSet":
                            {
                                "user_id": "$user_id",
                                "login_time": "$login_time",
                                "is_admin": "$is_admin",
                                "login_detail1": "$login_detail1"
                            }
                        }
                    }
                },
                //make last record
                {
                    $project:
                    {

                        last_login: { $arrayElemAt: ["$login_detils", -1] }
                    }
                },

                //username
                { $addFields: { object_id_user_id: { $toObjectId: "$_id.user_id" } } },
                {
                    $lookup: {
                        from: "users_v2",
                        localField: "object_id_user_id",
                        foreignField: "_id",
                        as: "user_name"
                    },

                },
                { $unwind: "$user_name" },
                { $project: { _id: 0, username: "$user_name.username", user_id: "$user_name.user_id", last_login: 1,
                user_group:"$user_name.group_mapping.group_id",full_name:"$user_name.full_name"} },
                //player
                {
                    $lookup: {
                        from: "player_module_dtl",
                        localField: "user_id",
                        foreignField: "user_id",
                        as: "player_detail"
                    }
                },
                { $unwind: "$player_detail" },
                {
                    $project: {
                        _id: 0, user_id: 1, last_login: 1,
                        course_id: "$player_detail.course_id", username: 1, 
                        // Sonar qube fix --> user_id is already projected
                        // user_id: 1, 
                        user_group: 1, full_name: 1, player_detail: 1, "lst_login": "$player_detail.updated_on"
                    }
                },
                { $sort: { "player_detail.updated_on": -1 } }                
            ]
        };
        let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
        if (responsedata && responsedata.data.length > 0) {
            return { success: true, message: responsedata.data }
        } else {
            return { success: false, message: 'There is no record' }
        }
    } catch (error) {

    }
}

let getuserdtl = async (data) => {
    try {
        var postdata = {
            database: 'user',
            model: 'users_v2',
            docType: 0,
            query: { username: data.username }
        };
        let responsedata = await invoke.makeHttpCall("post", "readData", postdata);
        if (responsedata && responsedata.data) {
            return { success: true, message: responsedata.data }
        } else {
            return { success: false, message: 'There is no more record.' }
        }
    } catch (error) {
        // Sonar qube fix --> returns same response in if else conditions
        // if (error && error.code == 'ECONNREFUSED') {
        //     return { success: false, status: 'Dataservice down please up.' }
        // }
        // else {
            return { success: false, status: 'Dataservice down please up.' }
        // }
    }

}
let searchRestofTheResult_username = async (params) => {
    try {
        var postdata = {
            database: 'user',
            model: 'login_history',
            docType: 1,
            query: [
                { $match: { username: params.username } },
                {
                    $group: {
                        _id: { "user_id": "$user_id", "login_detail1": "$login_detail1" }, login_cnt: { $sum: 1 },
                        "login_detils": {
                            "$addToSet":
                            {
                                "user_id": "$user_id",
                                "login_time": "$login_time",
                                "is_admin": "$is_admin",
                                "login_detail1": "$login_detail1"
                            }
                        }
                    }
                },
                //make last record
                {
                    $project:
                    {

                        last_login: { $arrayElemAt: ["$login_detils", -1] }
                    }
                },

                //username
                { $addFields: { object_id_user_id: { $toObjectId: "$_id.user_id" } } },
                {
                    $lookup: {
                        from: "users_v2",
                        localField: "object_id_user_id",
                        foreignField: "_id",
                        as: "user_name"
                    },

                },
                { $unwind: "$user_name" },
                { $project: { _id: 0, username: "$user_name.username", user_id: "$user_name.user_id", last_login: 1,
                user_group:"$user_name.group_mapping.group_id",full_name:"$user_name.full_name"} },
                //player
                {
                    $lookup: {
                        from: "player_module_dtl",
                        localField: "user_id",
                        foreignField: "user_id",
                        as: "player_detail"
                    }
                },
                { $unwind: "$player_detail" },
                {
                    $project: {
                        _id: 0, user_id: 1, last_login: 1,
                        course_id: "$player_detail.course_id", username: 1, 
                        // Sonar qube fix --> user_id is already projected
                        // user_id: 1, 
                        user_group: 1, full_name: 1, player_detail: 1, "lst_login": "$player_detail.updated_on"
                    }
                },
                { $sort: { "player_detail.updated_on": -1 } }                
            ]
        };
        let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
        if (responsedata && responsedata.data.length > 0) {
            return { success: true, message: responsedata.data }
        } else {
            return { success: false, message: 'There is no record' }
        }
    } catch (error) {

    }
}

const getTopicAttendanceDetailsByUsername = async (params) => { // Get 
    try {
        const date = new Date();
        var postdata1 = {
            database: 'course',
            model: 'batch_details',
            docType: 1,
            query: [
                { $match: { "user_details.id": params.user_id}},
                { $unwind: "$course_details"},
                { $project: {batchid: 1, courseId: "$course_details.id",
                "batchName": "$batchname"}},
                { $lookup: { 
                    from: "activity_details",
                    let: { batchId: "$batchid", courseId: "$courseId"},
                    pipeline: [
                    { $match:{ $and:[{ $expr: { $eq: ["$batchid", "$$batchId"] } },{ $expr: { $eq: ["$courseid", "$$courseId"] } }]
                                        }},
                    { $project: {"moduledetails.topicdetails.learners": 0, "moduledetails.topicdetails.trainers": 0}},
                    { $match:{ courseid: params.courseid}}
                    ],
                    as: "results"                   
                    }},
                { $unwind: "$results"},
                { $unwind: "$results.moduledetails"},
                { $unwind: "$results.moduledetails.topicdetails"},
                { $match: 
                    {
                        "$or": [
                          {
                            "results.moduledetails.topicdetails.activitytype": {
                              "$exists": true,
                              "$eq": "Live Classroom"
                            }
                          },
                          {
                            "results.moduledetails.topicdetails.activitytype": {
                              "$exists": true,
                              "$eq": "Recorded"
                            }
                          },
                           {
                            "results.moduledetails.topicdetails.activitytype": { "$exists": false }
                          }
                        ]
                      }
                },
                {
                    '$addFields': {
                      'ILTFlag': '$results.courselevel', 
                      'ILTData': '$results.coursedetails',
                        "results.moduledetails.topicdetails.batchId": "$batchid",
                        "results.moduledetails.topicdetails.courseId": "$courseId"
                    }
                  },
                { $facet: {
                    "Activity": [
                {"$project":{"results.moduledetails.topicdetails.attendencedetails": 0}},
                { $match: { "results.moduledetails.topicdetails.status": "true", "results.moduledetails.topicdetails.courseid": params.courseid } },
                {
                    $addFields:{ 
                    "Status": {
                    "$cond": { 
                      "if": { "$gt": [ "$results.moduledetails.topicdetails.startdate", date] }, 
                      "then": "Up Coming",
                      "else": {
                        "$cond": {
                          "if": { "$lt": ["$results.moduledetails.topicdetails.enddate", date]}, 
                          "then": "Completed", 
                          "else": "On going"
                                }
                            }
                        }
                    }}
                },
                { 
                   $project: { 
                                activity_details: "$results.moduledetails.topicdetails" , "status":"$Status"        
                        } 
                }],
                    "Attendance": [
                { $unwind: "$results.moduledetails.topicdetails.attendencedetails"},    
                { $match: { "results.moduledetails.topicdetails.attendencedetails.UserId" : params.user_id }},
                {
                    $project: {
                        "activity": "$results.moduledetails.topicdetails"
                    }
                }], 
                "ILT": [
                    {$group : {
                      _id:null,
                      "ILT": {$first : "$ILTData"},
                      "batchId": {"$first":"$batchid"},
                      "courseId": {"$first":"$courseId"},
                      "batchName":{"$first": "$batchName"}
                    }},
                    {
                      $addFields: {
                        "ILT": {
                          $map: {
                            input: "$ILT",
                            as: "iltItem",
                            in: {
                              status: {
                          "$cond": {
                            "if": {
                              "$gt": ["$$iltItem.startdate", date]
                            },
                            "then": "Upcoming",
                            "else": {
                              "$cond": {
                                "if": {
                                  "$lt": ["$$iltItem.enddate", date]
                                },
                                "then": "Completed",
                                "else": "Ongoing"
                              }
                            }
                          }
                        },
                              activity_details: {
                                  '$mergeObjects': [
                                    '$$iltItem',
                                    {
                                      'batchId': '$batchId',
                                      'courseId': '$courseId',
                                      'batchName':"$batchName"
                                    }
                                  ]
                                }
                            }
                          }
                        }
                      }
                    }
                  ],
                  "ILTAttendence": [
                     {$group : {
                      _id:null,
                      "ILT": {$first : "$ILTData"},
                      "batchId": {"$first":"$batchid"},
                      "courseId": {"$first":"$courseId"}
                    }},
                   {
                "$addFields": {
                  "ILTArray": {
                    "$map": {
                      "input": "$ILT",
                      "as": "iltItem",
                      "in": "$$iltItem"
                    }
                  }
                }
              },
              {$project: {
                "ILTArray":1
              }}
              ]
                    }},
                    {
                        '$project': {
                          'Attendance': 1, 
                          'Activity': {
                            '$concatArrays': [
                              {
                                '$ifNull': [
                                  '$Activity', []
                                ]
                              }, {
                                '$ifNull': [
                                  {
                                    '$arrayElemAt': [
                                      '$ILT.ILT', 0
                                    ]
                                  }, []
                                ]
                              }
                            ]
                          },
                          "ILTAttendence" : { $ifNull: [{ $arrayElemAt: ["$ILTAttendence.ILTArray", 0] }, []] }
                        }
                      }
                ]
        };
        const result = await invoke.makeHttpCall('post', 'aggregateData', postdata1);
        if (result.data) {
            let responseObj = result.data[0];
            var newResponseObj;
            if (result.data[0].Activity.length || result.data[0].Attendance.length) {
                let responseObj = result.data[0];
                var filterResponse =  await addILTStatus(params,responseObj);
                if(filterResponse && filterResponse.success){
                    responseObj = filterResponse.data;
                }
               responseObj.ILTAttendence.map((eachAtt)=>{
                    if(eachAtt.hasOwnProperty('attendencedetails')&&eachAtt.attendencedetails.length){
                        eachAtt.attendencedetails = eachAtt.attendencedetails.find(userAtt => userAtt.UserId == params.user_id); 
                    }else{
                        eachAtt.attendencedetails ={};
                    }
                    responseObj.Attendance.push({ activity: eachAtt, _id: null });
                    return eachAtt; 
                });
                return { success: true, message: 'Found Data!', data: responseObj};
            } else {
                return { success: false, message: 'There is no record' };
            }
        } else {
            return { success: false, message: 'There is no record' };
        }
    } catch (err) {
        return { success: false, message: 'Error While Fetching!' };
    }
};

const addILTStatus = async (details,params) => {
    try {
        let activityIds = params.ILTAttendence.map(obj => String(obj.activityid));
        var getILTUsers = {
            database: 'user',
            model: 'userILTFeedback',
            docType: 1,
            query: { userId: details.user_id, batchId: details.batchId, courseId: details.courseid, activityId: { $in: activityIds } }
        };
        let checkUserSubmission = await invoke.makeHttpCall("post", "readData", getILTUsers);
        var userActivities = [];
        if (checkUserSubmission && checkUserSubmission.data && checkUserSubmission.data.length) {
            userActivities = checkUserSubmission.data;
        }

        let filteredActivity = await params.Activity.map((eachAct) => {
            if (eachAct.hasOwnProperty('activity_details') && eachAct.activity_details.
                activitytype == 'ILT') {
                let filterAct = userActivities.find(userAct => userAct.activityId == eachAct.activity_details.activityid);
                if (filterAct && filterAct.activityId == eachAct.activity_details.activityid && filterAct.userId == details.user_id) {
                    eachAct.activity_details.feedbackStatus = 'submitted'
                } else {
                    eachAct.activity_details.feedbackStatus = 'notSubmitted'
                }
            }
            return eachAct;
        });
        params.Activity = filteredActivity;
        return { success: true, data: params };

    } catch (error) {
        return { success: false, message: 'Error While Fetching!' };
    }
};
const getTopicAttendanceDetailsByUsername_old = async (params) => { // Get 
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
            { $match: { "result.moduledetails.topicdetails.courseid": params.courseid } },
            { $match: 
                { 
                    $or: [ { "result.moduledetails.topicdetails.activitytype": "Live Classroom"},
                        {"result.moduledetails.topicdetails.activitytype": "Recorded"}]
                } 
            },       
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
            model: 'activity_details',
            docType: 1,
            query: [
                {
                    $match: {
                        "courseid": params.courseid
                    }
                },
                {
                    $unwind:{ "path": "$moduledetails","preserveNullAndEmptyArrays": true}
                },
                {
                    $unwind:{ "path": "$moduledetails.topicdetails","preserveNullAndEmptyArrays": true }
                },
                { 
                    $match: { 
                            $or: [ { "moduledetails.topicdetails.activitytype": "Live Classroom"},
                                {"moduledetails.topicdetails.activitytype": "Recorded"}] 
                            } 
                },
                {
                    $unwind: { "path": "$moduledetails.topicdetails.attendencedetails","preserveNullAndEmptyArrays": true }
                },
                {
                    $match: {
                            "moduledetails.topicdetails.attendencedetails.UserId" : params.user_id
                            }
                },
                {
                    $project: {
                        "activity": "$moduledetails.topicdetails"
                    }
                }
            ]
        };
        const result = await invoke.makeHttpCall('post', 'aggregateData', postdata1);
        const finalResponse = {
            'Activity': responsedata.data.length === 0 ? [] : responsedata.data,
            'Attendance': result.data.length === 0 ? [] : result.data
        };
        if (result.data.length || responsedata.data.length) {
            // return { success: true, message: 'Found Data!', data: finalResponse };
            return { success: true, message: 'Found Data!', data: finalResponse};
        } else {
            return { success: false, message: 'There is no record' };
        }
    } catch (err) {
        return { success: false, message: 'Error While Fetching!' };
    }
};

const getQuizDetailsByUser = async (params) => { // Get 
    try {
        const date = new Date();

        var postdata = {
            database: 'course',
            model: 'batch_details',
            docType: 1,
            query: [{$match: { "batchid": params.batchid} },
            {$unwind:"$user_details"},
            {$match:{"user_details.email":params.emailid}},
            { $lookup:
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
            { $match: { "result.moduledetails.topicdetails.courseid": params.course_id } },
            { $match:{ "result.moduledetails.topicdetails.activitytype": "Quiz"}},
            {$sort:{"result.moduledetails.topicdetails.quiz_id":1}},      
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
            {$project: {activity_details: "$result.moduledetails.topicdetails" , "status":"$Status","email":"$user_details.email"}}
            ]
        };
        let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);

        const finalResponse = {
            'quiz': responsedata.data.length === 0 ? [] : responsedata.data
        };
        if (responsedata.data.length) {
            return { success: true, message: 'Found Data!', "quiz_data": finalResponse.quiz};
        } else {
            return { success: false, message: 'There is no record' };
        }
    } catch (err) {
        return { success: false, message: 'Error While Fetching!' };
    }
};
let getquizscore = async (data) => {
    try {
            var getquizdetails = {
                database: 'user',
                model: 'surprise_test',
                docType: 1,
                query: {batchid:data.batchid,course_id:data.course_id,email:data.emailid}
            }
            const quiz_res = await invoke.makeHttpCall("post", "readData", getquizdetails);
            if(quiz_res.data.length != 0){
                return {success:true,data:quiz_res.data,message:"Data Found"}; 
            }else{
                return {success:false,data:[],message:"No Data Found"};
            }         
    } catch (error) {
           return {success:false,data:error};
    }
};
const getQuizDetails = async (params) => { // Get 
    try {
        const date = new Date();

        var postdata = {
            database: 'course',
            model: 'activity_details',
            docType: 1,
            query: [
                { $match: { "batchid": params.batchid, "courseid": params.course_id, "moduledetails.topicdetails.courseid": params.course_id } },
                { $unwind: "$moduledetails" },
                { $unwind: "$moduledetails.topicdetails" },
                { $match: { "moduledetails.topicdetails.status": "true", "moduledetails.topicdetails.courseid": params.course_id, "moduledetails.topicdetails.activitytype": "Quiz" } },
                { $sort: { "moduledetails.topicdetails.quiz_id": 1 } },
                {
                    $addFields: {
                        "Status": {
                            "$cond": {
                                "if": { "$gt": ["$moduledetails.topicdetails.startdate", date] },
                                "then": "Up Coming",
                                "else": {
                                    "$cond": {
                                        "if": { "$lt": ["$moduledetails.topicdetails.enddate", date] },
                                        "then": "Completed",
                                        "else": "On going"
                                    }
                                }
                            }
                        }
                    }
                },
                { $project: { activity_details: "$moduledetails.topicdetails", "status": "$Status" } }
            ]
        };
        let responsedata = await invoke.makeHttpCall("post", "aggregateData", postdata);
        const finalResponse = {
            'quiz': responsedata.data.length === 0 ? [] : responsedata.data
        };
        if (responsedata.data.length) {
            return { success: true, message: 'Found Data!', "quiz_data": finalResponse.quiz };
        } else {
            return { success: false, message: 'There is no record' };
        }
    } catch (err) {
        return { success: false, message: 'Error While Fetching!' };
    }
};
module.exports = {
    course_fields_validation,
    coursecreation,
    updatecourse,
    playerstatusdetail,
    arrayngecoursename,
    checkcoursename,
    getcoursedynamically,
    generateCsvFile,
    playerstatusdetail_report,
    searchcoursebasedonanything,
    playerstatusdetail_totalcount,
    searchRestofTheResult,
    getuserdtl,
    searchRestofTheResult_username,
    course_creation,
    update_course,
    getTopicAttendanceDetailsByUsername,
    getQuizDetailsByUser,
    getquizscore,
    getQuizDetails
};