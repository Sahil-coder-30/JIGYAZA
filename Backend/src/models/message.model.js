import mongoose from "mongoose";

const messageSchema = new mongoose.Schema({
    chat : {
        type : mongoose.Schema.Types.ObjectId,
        ref : "chat",
        required : true

    },
    content : {
         type : String,
         default : ""
    },
    thinking : {
         type : String,
         default : ""
    },
    role : {
         type : String ,
         enum : ["user" , "ai"],
         required : true
    }
} , {timestamps : true})

messageSchema.index({ chat : 1 , createdAt : 1 });


const messageModel = mongoose.model("message" , messageSchema);
export default messageModel;